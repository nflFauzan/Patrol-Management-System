import type { CheckpointMasterItem } from '@patrol/types';
import { generateQrMatrix } from '../components/admin/QrCodeSvg';
import { getCategoryMeta, getCheckpointQrPayloadUrl } from './checkpointQr';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generates a print-ready 300-DPI PNG data URL (960x1260px) for a physical
 * checkpoint QR sticker and triggers a clean browser download.
 */
export function buildCheckpointStickerPngDataUrl(checkpoint: CheckpointMasterItem): string {
  const width = 960;
  const height = 1260;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pembuatan gambar Canvas.');
  }

  const token = checkpoint.qrCodeToken || checkpoint.id;
  const qrUrl = getCheckpointQrPayloadUrl(token);
  const categoryMeta = getCategoryMeta(checkpoint.category);
  const matrix = generateQrMatrix(qrUrl);

  // Outer white canvas + crisp print border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0B0B0D';
  ctx.stroke();

  // Header company name + division badge
  ctx.fillStyle = '#3F3F46';
  ctx.font = '700 28px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('PT BERDIKARI MAJU SELARAS', 64, 96);

  const badgeText = categoryMeta.shortLabel.toUpperCase();
  ctx.font = '700 24px Inter, system-ui, -apple-system, sans-serif';
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = badgeTextW + 48;
  const badgeH = 52;
  const badgeX = width - 64 - badgeW;
  const badgeY = 96 - badgeH / 2;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 12);
  ctx.fillStyle = categoryMeta.stickerAccent;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, 97);

  // Header divider
  ctx.strokeStyle = '#D4D4D8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 146);
  ctx.lineTo(width - 64, 146);
  ctx.stroke();

  // QR Frame box
  const qrBoxSize = 680;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 186;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#D4D4D8';
  ctx.stroke();

  // Crisp pixel-aligned QR code with 4-module quiet zone
  const quietZone = 4;
  const totalModules = matrix.length + quietZone * 2;
  const innerArea = qrBoxSize - 40;
  const cellPx = Math.floor(innerArea / totalModules);
  const actualQrPx = cellPx * totalModules;
  const qrOriginX = Math.floor((width - actualQrPx) / 2);
  const qrOriginY = Math.floor(qrBoxY + (qrBoxSize - actualQrPx) / 2);

  ctx.fillStyle = '#000000';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          qrOriginX + (c + quietZone) * cellPx,
          qrOriginY + (r + quietZone) * cellPx,
          cellPx,
          cellPx,
        );
      }
    }
  }

  // Footer divider
  ctx.strokeStyle = '#D4D4D8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 906);
  ctx.lineTo(width - 64, 906);
  ctx.stroke();

  // Checkpoint title & metadata
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0B0B0D';
  ctx.font = '800 40px Inter, system-ui, -apple-system, sans-serif';
  const titleLines = wrapLines(ctx, checkpoint.name.toUpperCase(), width - 128, 2);
  let cursorY = 938;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 50;
  }

  if (checkpoint.locationDetail) {
    cursorY += 6;
    ctx.fillStyle = '#3F3F46';
    ctx.font = '500 30px Inter, system-ui, -apple-system, sans-serif';
    ctx.fillText(checkpoint.locationDetail.slice(0, 48), width / 2, cursorY);
    cursorY += 44;
  }

  cursorY += 8;
  ctx.fillStyle = '#18181B';
  ctx.font = '700 32px Inter, system-ui, -apple-system, sans-serif';
  ctx.fillText((checkpoint.siteName || 'Area Operasional').slice(0, 46), width / 2, cursorY);
  cursorY += 54;

  ctx.fillStyle = '#52525B';
  ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(`TOKEN: ${token}`, width / 2, Math.min(cursorY, height - 84));

  return canvas.toDataURL('image/png');
}

export function downloadCheckpointStickerPng(checkpoint: CheckpointMasterItem): void {
  const token = (checkpoint.qrCodeToken || checkpoint.id).replace(/[^A-Za-z0-9_-]/g, '_');
  const dataUrl = buildCheckpointStickerPngDataUrl(checkpoint);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `stiker-qr-${token}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
