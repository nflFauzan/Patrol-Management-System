import * as fs from 'fs';
import * as path from 'path';

/**
 * Saves a base64 encoded image string to the uploads directory on disk
 * and returns the web-accessible URL path (/uploads/<filename>).
 */
export function saveBase64Image(
  base64Data?: string | null,
  prefix = 'photo',
  userId = 'usr',
): string | null {
  if (!base64Data || typeof base64Data !== 'string' || base64Data.trim() === '') {
    return null;
  }

  try {
    // If it's already an absolute URL or path, keep it
    if (
      base64Data.startsWith('http://') ||
      base64Data.startsWith('https://') ||
      base64Data.startsWith('/uploads/') ||
      base64Data.startsWith('foto/') ||
      base64Data.startsWith('foto-patroli/')
    ) {
      return base64Data;
    }

    // Validate and extract MIME type if Data URI prefix is present
    let mimeType = 'image/jpeg';
    let ext = 'jpg';
    const dataUriMatch = base64Data.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,/i);
    if (base64Data.startsWith('data:')) {
      if (!dataUriMatch) {
        console.warn('Rejected non-image or unsupported image MIME type');
        return null;
      }
      mimeType = dataUriMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUriMatch[1].toLowerCase();
      ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    }

    // Strip data URI prefix if present (e.g. data:image/jpeg;base64,)
    const cleanBase64 = base64Data.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    // Reject oversized payloads (> ~5MB binary)
    if (cleanBase64.length > 7 * 1024 * 1024) {
      console.warn('Rejected oversized base64 image (>5MB)');
      return null;
    }

    // In ephemeral cloud hosts (e.g. Render production) or when PERSIST_PHOTOS_INLINE=true,
    // persist compressed image as a Data URI in PostgreSQL TEXT so photos survive container redeploys.
    const persistInline =
      process.env.PERSIST_PHOTOS_INLINE === 'true' ||
      process.env.RENDER === 'true' ||
      process.env.NODE_ENV === 'production';

    if (persistInline) {
      return `data:${mimeType};base64,${cleanBase64}`;
    }

    const uploadsDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const buffer = Buffer.from(cleanBase64, 'base64');

    const filename = `${prefix}_${userId}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
    const filePath = path.join(uploadsDir, filename);

    fs.writeFileSync(filePath, buffer);
    return `/uploads/${filename}`;
  } catch (err: any) {
    console.error('Failed to save base64 image to disk:', err.message);
    return null;
  }
}

/**
 * Normalizes a stored photo key into a web-accessible URL
 */
export function normalizePhotoUrl(photoKey?: string | null): string | null {
  if (!photoKey || typeof photoKey !== 'string') return null;
  if (
    photoKey.startsWith('http://') ||
    photoKey.startsWith('https://') ||
    photoKey.startsWith('data:image/')
  ) {
    return photoKey;
  }
  const backendBase = process.env.PUBLIC_BACKEND_URL?.replace(/\/$/, '') || '';
  const cleanKey = photoKey.startsWith('/') ? photoKey : `/uploads/${photoKey}`;
  return backendBase ? `${backendBase}${cleanKey}` : cleanKey;
}
