import {
  Controller,
  Get,
  Query,
  Param,
  Res,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import * as fs from 'fs';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { StorageService } from './storage.service';

@Controller('media')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Get('signed-url')
  @UseGuards(JwtAuthGuard)
  getSignedUrl(@Query('key') key?: string) {
    if (!key) {
      throw new BadRequestException('Parameter key wajib diisi');
    }
    const { key: cleanKey, exp, sig } = this.storageService.generateSignedParams(key);
    return {
      url: `/api/v1/media/file/${encodeURIComponent(cleanKey)}?exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  @Get('file/:key')
  serveSignedFile(
    @Param('key') key: string,
    @Query('exp') expStr: string,
    @Query('sig') sig: string,
    @Res() reply: FastifyReply,
  ) {
    const exp = Number(expStr);
    if (!this.storageService.verifySignedParams(key, exp, sig)) {
      throw new ForbiddenException('Signed URL tidak valid atau sudah kedaluwarsa');
    }

    const filePath = this.storageService.resolvePrivateFilePath(key);
    if (!filePath) {
      throw new NotFoundException('File media tidak ditemukan');
    }

    const ext = filePath.split('.').pop()?.toLowerCase();
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

    reply.header('Content-Type', mime);
    reply.header('Cache-Control', 'private, max-age=300');
    return reply.send(fs.createReadStream(filePath));
  }
}
