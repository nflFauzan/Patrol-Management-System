import { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  let service: StorageService;

  beforeEach(() => {
    const mockConfig = {
      get: jest.fn().mockImplementation((key: string) =>
        key === 'MEDIA_SIGNING_SECRET' ? 'test_secret_123' : undefined,
      ),
    } as unknown as ConfigService;
    service = new StorageService(mockConfig);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  it('generates and verifies HMAC signed URL parameters', () => {
    const signed = service.generateSignedParams('selfie_user1_123.jpg', 900);
    expect(service.verifySignedParams(signed.key, signed.exp, signed.sig)).toBe(true);
    expect(service.verifySignedParams(signed.key, signed.exp, 'tampered_sig')).toBe(false);
    expect(service.verifySignedParams(signed.key, Math.floor(Date.now() / 1000) - 10, signed.sig)).toBe(false);
  });

  it('rejects path traversal keys', () => {
    expect(() => service.sanitizeFilename('../../etc/passwd')).not.toThrow();
    // basename strips traversal; empty/dot keys throw
    expect(() => service.sanitizeFilename('..')).toThrow();
    expect(() => service.sanitizeFilename('')).toThrow();
  });
});
