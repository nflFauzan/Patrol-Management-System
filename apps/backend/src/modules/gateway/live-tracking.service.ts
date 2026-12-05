import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { LiveTrackingDivision, OfficerLocationPayload } from '@patrol/types';

const GEO_KEY = 'tracking:officers:geo';
const ACTIVE_SET_KEY = 'tracking:officers:active';
const OFFICER_KEY_PREFIX = 'tracking:officer:';
const OFFICER_TTL_SECONDS = 75;

/**
 * Manages live on-duty officer coordinates in Redis GEO + expiring JSON metadata,
 * with automatic in-memory fallback when Redis is unavailable in local dev/test.
 */
@Injectable()
export class LiveTrackingService implements OnModuleDestroy {
  private readonly logger = new Logger(LiveTrackingService.name);
  private redis: Redis | null = null;
  private redisReady = false;
  private readonly fallbackStore = new Map<
    string,
    { payload: OfficerLocationPayload; expiresAt: number }
  >();

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    const redisHost = this.configService.get<string>('REDIS_HOST');
    if (!redisUrl && !redisHost) {
      this.logger.warn('REDIS_URL / REDIS_HOST not configured; using in-memory live tracking fallback');
      return;
    }

    try {
      this.redis = redisUrl
        ? new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 })
        : new Redis({
            host: redisHost || '127.0.0.1',
            port: this.configService.get<number>('REDIS_PORT', 6379),
            password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
            lazyConnect: true,
            maxRetriesPerRequest: 1,
          });

      this.redis.on('ready', () => {
        this.redisReady = true;
        this.logger.log('Redis connected for Live Tracking GEO store');
      });
      this.redis.on('error', (err) => {
        if (this.redisReady) {
          this.logger.warn(`Redis error, falling back to memory: ${err.message}`);
        }
        this.redisReady = false;
      });
      this.redis.connect().catch((err) => {
        this.logger.warn(`Redis connection skipped (fallback active): ${err.message}`);
        this.redisReady = false;
      });
    } catch (err: any) {
      this.logger.warn(`Failed to initialize Redis client: ${err.message}`);
      this.redis = null;
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  isValidCoordinate(lat: unknown, lng: unknown): boolean {
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    if (lat === 0 && lng === 0) return false;
    return true;
  }

  normalizeDivision(division?: string | null): LiveTrackingDivision {
    const upper = (division || '').toUpperCase();
    if (upper.includes('CLEAN')) return 'Cleaning Service';
    if (upper.includes('DRIV')) return 'Driver';
    if (upper.includes('STAFF')) return 'Staff';
    return 'Security';
  }

  async upsertLocation(payload: OfficerLocationPayload): Promise<boolean> {
    if (!payload?.officerId || !this.isValidCoordinate(payload.lat, payload.lng)) {
      return false;
    }

    const normalized: OfficerLocationPayload = {
      ...payload,
      division: this.normalizeDivision(payload.division),
      timestamp: payload.timestamp || new Date().toISOString(),
    };

    if (this.redis && this.redisReady) {
      try {
        const pipeline = this.redis.pipeline();
        pipeline.geoadd(GEO_KEY, normalized.lng, normalized.lat, normalized.officerId);
        pipeline.setex(
          `${OFFICER_KEY_PREFIX}${normalized.officerId}`,
          OFFICER_TTL_SECONDS,
          JSON.stringify(normalized),
        );
        pipeline.sadd(ACTIVE_SET_KEY, normalized.officerId);
        await pipeline.exec();
        return true;
      } catch (err: any) {
        this.logger.warn(`Redis upsertLocation failed, using memory: ${err.message}`);
      }
    }

    this.fallbackStore.set(normalized.officerId, {
      payload: normalized,
      expiresAt: Date.now() + OFFICER_TTL_SECONDS * 1000,
    });
    return true;
  }

  async removeOfficer(officerId: string): Promise<void> {
    if (!officerId) return;
    this.fallbackStore.delete(officerId);

    if (this.redis && this.redisReady) {
      try {
        const pipeline = this.redis.pipeline();
        pipeline.del(`${OFFICER_KEY_PREFIX}${officerId}`);
        pipeline.zrem(GEO_KEY, officerId);
        pipeline.srem(ACTIVE_SET_KEY, officerId);
        await pipeline.exec();
      } catch (err: any) {
        this.logger.warn(`Redis removeOfficer failed: ${err.message}`);
      }
    }
  }

  async getOnlineOfficers(siteId?: string): Promise<OfficerLocationPayload[]> {
    const now = Date.now();

    if (this.redis && this.redisReady) {
      try {
        const ids = await this.redis.smembers(ACTIVE_SET_KEY);
        if (!ids.length) return [];

        const keys = ids.map((id) => `${OFFICER_KEY_PREFIX}${id}`);
        const values = await this.redis.mget(...keys);
        const expiredIds: string[] = [];
        const active: OfficerLocationPayload[] = [];

        values.forEach((raw, idx) => {
          if (!raw) {
            expiredIds.push(ids[idx]);
            return;
          }
          try {
            const parsed = JSON.parse(raw) as OfficerLocationPayload;
            if (!siteId || parsed.siteId === siteId) {
              active.push(parsed);
            }
          } catch {
            expiredIds.push(ids[idx]);
          }
        });

        if (expiredIds.length > 0) {
          const cleanup = this.redis.pipeline();
          cleanup.srem(ACTIVE_SET_KEY, ...expiredIds);
          cleanup.zrem(GEO_KEY, ...expiredIds);
          await cleanup.exec();
        }

        return active;
      } catch (err: any) {
        this.logger.warn(`Redis getOnlineOfficers failed, using memory: ${err.message}`);
      }
    }

    const result: OfficerLocationPayload[] = [];
    for (const [id, entry] of this.fallbackStore.entries()) {
      if (entry.expiresAt <= now) {
        this.fallbackStore.delete(id);
        continue;
      }
      if (!siteId || entry.payload.siteId === siteId) {
        result.push(entry.payload);
      }
    }
    return result;
  }
}
