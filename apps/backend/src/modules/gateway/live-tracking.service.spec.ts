import { ConfigService } from '@nestjs/config';
import { LiveTrackingService } from './live-tracking.service';
import { OfficerLocationPayload } from '@patrol/types';

describe('LiveTrackingService', () => {
  let service: LiveTrackingService;

  beforeEach(() => {
    const mockConfig = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    service = new LiveTrackingService(mockConfig);
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('validates GPS coordinates and rejects (0,0), NaN, and out-of-range values', () => {
    expect(service.isValidCoordinate(-6.5627, 106.8561)).toBe(true);
    expect(service.isValidCoordinate(0, 0)).toBe(false);
    expect(service.isValidCoordinate(NaN, 106.85)).toBe(false);
    expect(service.isValidCoordinate(95, 106.85)).toBe(false);
    expect(service.isValidCoordinate(-6.5, 190)).toBe(false);
  });

  it('normalizes backend divisions to UI display divisions', () => {
    expect(service.normalizeDivision('SECURITY')).toBe('Security');
    expect(service.normalizeDivision('CLEANING')).toBe('Cleaning Service');
    expect(service.normalizeDivision('DRIVER')).toBe('Driver');
    expect(service.normalizeDivision('STAFF')).toBe('Staff');
  });

  it('stores and retrieves online officers filtered by siteId, and removes on offline', async () => {
    const officer1: OfficerLocationPayload = {
      officerId: 'u-1',
      fullName: 'Hendra Wijaya',
      division: 'Security',
      siteId: 'site-a',
      lat: -6.5627,
      lng: 106.8561,
      heading: 90,
      accuracy: 12,
      timestamp: '2026-12-05T10:00:00.000Z',
    };
    const officer2: OfficerLocationPayload = {
      officerId: 'u-2',
      fullName: 'Akmal Subagja',
      division: 'Cleaning Service',
      siteId: 'site-b',
      lat: -6.57,
      lng: 106.86,
      timestamp: '2026-12-05T10:00:05.000Z',
    };

    expect(await service.upsertLocation(officer1)).toBe(true);
    expect(await service.upsertLocation(officer2)).toBe(true);

    const all = await service.getOnlineOfficers();
    expect(all).toHaveLength(2);

    const siteA = await service.getOnlineOfficers('site-a');
    expect(siteA).toHaveLength(1);
    expect(siteA[0].officerId).toBe('u-1');

    await service.removeOfficer('u-1');
    const remaining = await service.getOnlineOfficers();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].officerId).toBe('u-2');
  });

  it('rejects invalid coordinates from upsertLocation', async () => {
    const ok = await service.upsertLocation({
      officerId: 'u-bad',
      fullName: 'Bad GPS',
      division: 'Security',
      siteId: 'site-a',
      lat: 0,
      lng: 0,
      timestamp: new Date().toISOString(),
    });
    expect(ok).toBe(false);
    expect(await service.getOnlineOfficers()).toHaveLength(0);
  });
});
