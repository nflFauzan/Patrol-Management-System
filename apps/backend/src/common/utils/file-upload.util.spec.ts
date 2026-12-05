import { saveBase64Image, normalizePhotoUrl } from './file-upload.util';
import * as fs from 'fs';
import * as path from 'path';

describe('file-upload.util', () => {
  const uploadsDir = path.join(process.cwd(), 'uploads');

  it('TC-FILE-01: should return null for empty or null base64 input', () => {
    expect(saveBase64Image(null)).toBeNull();
    expect(saveBase64Image(undefined)).toBeNull();
    expect(saveBase64Image('')).toBeNull();
    expect(saveBase64Image('   ')).toBeNull();
  });

  it('TC-FILE-02: should preserve existing URLs or paths', () => {
    expect(saveBase64Image('https://example.com/photo.jpg')).toBe('https://example.com/photo.jpg');
    expect(saveBase64Image('/uploads/myphoto.jpg')).toBe('/uploads/myphoto.jpg');
    expect(saveBase64Image('foto-patroli/legacy.jpg')).toBe('foto-patroli/legacy.jpg');
  });

  it('TC-FILE-03: should decode valid base64 and save to private uploads directory', () => {
    // 1x1 transparent PNG in base64
    const sampleBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const resultKey = saveBase64Image(sampleBase64, 'test_selfie', 'usr-test-123');

    expect(resultKey).toBeDefined();
    expect(resultKey).toMatch(/^test_selfie_usr-test-123_\d+_\d+\.png$/);

    const savedFilePath = path.join(process.cwd(), 'uploads_private', resultKey!);
    expect(fs.existsSync(savedFilePath)).toBe(true);

    // Clean up test file
    fs.unlinkSync(savedFilePath);
  });

  it('TC-FILE-04: normalizePhotoUrl should format correctly', () => {
    expect(normalizePhotoUrl(null)).toBeNull();
    expect(normalizePhotoUrl('https://example.com/avatar.jpg')).toBe('https://example.com/avatar.jpg');
    expect(normalizePhotoUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe('data:image/jpeg;base64,/9j/4AAQ');
    expect(normalizePhotoUrl('/uploads/avatar.jpg')).toBe('/uploads/avatar.jpg');
    expect(normalizePhotoUrl('selfie_in_123.jpg')).toBe('/uploads/selfie_in_123.jpg');
  });

  it('TC-FILE-05: should persist inline Data URI when PERSIST_PHOTOS_INLINE=true', () => {
    const prev = process.env.PERSIST_PHOTOS_INLINE;
    process.env.PERSIST_PHOTOS_INLINE = 'true';
    try {
      const sampleBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
      const res = saveBase64Image(sampleBase64, 'selfie_in', 'usr-1');
      expect(res).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
    } finally {
      if (prev === undefined) delete process.env.PERSIST_PHOTOS_INLINE;
      else process.env.PERSIST_PHOTOS_INLINE = prev;
    }
  });
});
