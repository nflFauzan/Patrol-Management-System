import {
  buildCheckpointQrUrl,
  CHECKPOINT_CATEGORIES,
  CheckpointCategory,
  DEFAULT_PWA_BASE_URL,
} from '@patrol/types';

export interface CategoryMeta {
  value: CheckpointCategory;
  label: string;
  shortLabel: string;
  badgeClass: string;
  stickerAccent: string;
  placeholders: {
    name: string;
    locationDetail: string;
    taskDescription: string;
  };
}

export const CHECKPOINT_CATEGORY_OPTIONS: readonly CategoryMeta[] = [
  {
    value: 'Security',
    label: 'Security (Satpam)',
    shortLabel: 'Security',
    badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
    stickerAccent: '#0284C7',
    placeholders: {
      name: 'Contoh: Pos 1 Gerbang Utama',
      locationDetail: 'Contoh: Gerbang Depan Sisi Utara',
      taskDescription: 'Contoh: Periksa segel gerbang, buku tamu, dan lampu perimeter.',
    },
  },
  {
    value: 'Cleaning Service',
    label: 'Cleaning Service',
    shortLabel: 'Cleaning Service',
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
    stickerAccent: '#059669',
    placeholders: {
      name: 'Contoh: Toilet Eksekutif Lantai 1',
      locationDetail: 'Contoh: Koridor Lobby Sayap Timur',
      taskDescription: 'Contoh: Pel lantai, kosongkan tempat sampah, isi ulang sabun dan tisu.',
    },
  },
  {
    value: 'Driver',
    label: 'Driver (Logistik)',
    shortLabel: 'Driver',
    badgeClass: 'bg-[#D4A84B]/15 text-[#D4A84B] border-[#D4A84B]/35',
    stickerAccent: '#B45309',
    placeholders: {
      name: 'Contoh: Pool Armada Truk Box 01',
      locationDetail: 'Contoh: Area Loading Dock Gudang B',
      taskDescription: 'Contoh: Verifikasi kondisi ban, odometer awal, surat jalan, dan segel kargo.',
    },
  },
] as const;

export function getCategoryMeta(category?: string | null): CategoryMeta {
  const normalized = (category || '').trim().toLowerCase();
  const matched = CHECKPOINT_CATEGORY_OPTIONS.find(
    (opt) =>
      opt.value.toLowerCase() === normalized ||
      (normalized === 'cleaning' && opt.value === 'Cleaning Service'),
  );
  return matched || CHECKPOINT_CATEGORY_OPTIONS[0];
}

export function isValidCheckpointCategory(value: string): value is CheckpointCategory {
  return (CHECKPOINT_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Generates a read-only unique QR code token for new checkpoints.
 * Format: QR-<SITECODE>-<TIME4><RAND4> (uppercase alphanumeric + hyphens).
 */
export function generateCheckpointQrToken(siteCode?: string | null): string {
  const prefix =
    (siteCode || 'POS')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 6) || 'POS';
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `QR-${prefix}-${timePart}${randPart}`;
}

/**
 * Builds the canonical deep-link URL encoded inside printed QR stickers.
 * Matches `parseCheckpointQrPayload` in `@patrol/types` 1:1.
 */
export function getCheckpointQrPayloadUrl(qrCodeToken: string): string {
  const baseUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : DEFAULT_PWA_BASE_URL;
  return buildCheckpointQrUrl(qrCodeToken, baseUrl);
}
