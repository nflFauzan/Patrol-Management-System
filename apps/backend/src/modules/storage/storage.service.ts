import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const RETENTION_DAYS = 180;
const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes
const DAILY_PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StorageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private readonly storageDir: string;
  private readonly signingSecret: string;
  private purgeTimer: NodeJS.Timeout | null = null;

  constructor(private readonly configService: ConfigService) {
    this.storageDir = path.join(process.cwd(), 'uploads_private');
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
    this.signingSecret =
      this.configService.get<string>('MEDIA_SIGNING_SECRET') ||
      this.configService.get<string>('JWT_ACCESS_SECRET') ||
      this.configService.get<string>('JWT_SECRET') ||
      'dev_media_signing_secret_2026';
  }

  onModuleInit() {
    this.purgeExpiredMedia(RETENTION_DAYS);
    this.purgeTimer = setInterval(() => {
      this.purgeExpiredMedia(RETENTION_DAYS);
    }, DAILY_PURGE_INTERVAL_MS);
    if (this.purgeTimer.unref) {
      this.purgeTimer.unref();
    }
  }

  onModuleDestroy() {
    if (this.purgeTimer) {
      clearInterval(this.purgeTimer);
      this.purgeTimer = null;
    }
  }

  sanitizeFilename(key: string): string {
    const clean = path.basename(key || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!clean || clean === '.' || clean === '..') {
      throw new Error('Invalid media key');
    }
    return clean;
  }

  generateSignedParams(key: string, ttlSeconds = SIGNED_URL_TTL_SECONDS): { key: string; exp: number; sig: string } {
    const cleanKey = this.sanitizeFilename(key);
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${cleanKey}:${exp}`)
      .digest('hex');
    return { key: cleanKey, exp, sig };
  }

  verifySignedParams(key: string, exp: number, sig: string): boolean {
    try {
      const cleanKey = this.sanitizeFilename(key);
      if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
        return false;
      }
      const expected = crypto
        .createHmac('sha256', this.signingSecret)
        .update(`${cleanKey}:${exp}`)
        .digest('hex');
      const sigBuf = Buffer.from(sig || '', 'utf8');
      const expBuf = Buffer.from(expected, 'utf8');
      if (sigBuf.length !== expBuf.length) return false;
      return crypto.timingSafeEqual(sigBuf, expBuf);
    } catch {
      return false;
    }
  }

  resolvePrivateFilePath(key: string): string | null {
    try {
      const cleanKey = this.sanitizeFilename(key);
      const privatePath = path.join(this.storageDir, cleanKey);
      if (fs.existsSync(privatePath)) return privatePath;
      // Backward compatibility for legacy files in ./uploads during transition
      const legacyPath = path.join(process.cwd(), 'uploads', cleanKey);
      if (fs.existsSync(legacyPath)) return legacyPath;
      return null;
    } catch {
      return null;
    }
  }

  purgeExpiredMedia(maxAgeDays = RETENTION_DAYS): number {
    const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
    let deletedCount = 0;

    for (const dir of [this.storageDir, path.join(process.cwd(), 'uploads')]) {
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir)) {
        const fullPath = path.join(dir, entry);
        try {
          const stat = fs.statSync(fullPath);
          if (stat.isFile() && stat.mtimeMs < cutoffMs) {
            fs.unlinkSync(fullPath);
            deletedCount++;
          }
        } catch {
          // Ignore individual file unlink failures
        }
      }
    }

    if (deletedCount > 0) {
      this.logger.log(`Media retention purge: removed ${deletedCount} file(s) older than ${maxAgeDays} days`);
    }
    return deletedCount;
  }
}
