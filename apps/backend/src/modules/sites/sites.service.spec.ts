import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { SitesService } from './sites.service';
import { DatabaseService } from '../../database/database.service';

describe('SitesService (Area & Site Management + PostGIS Geofence)', () => {
  let service: SitesService;
  let dbMock: Partial<DatabaseService>;

  const sampleRow = {
    id: '11111111-1111-1111-1111-111111111111',
    code: 'HQJKT-1111',
    name: 'Kantor Pusat Jakarta',
    description: 'Gedung utama operasional',
    address: 'Jl. Jenderal Sudirman Kav. 10',
    city: 'Jakarta Selatan',
    facilityType: 'Kantor Pusat',
    picName: 'Budi Santoso',
    picPhone: '081234567890',
    operationalHours: '24 Jam (3 Shift)',
    latitude: -6.2088,
    longitude: 106.8456,
    geofenceRadiusMeters: 150,
    shiftPagiIn: '07:00:00',
    shiftPagiOut: '15:00:00',
    shiftSiangIn: '15:00:00',
    shiftSiangOut: '23:00:00',
    shiftMalamIn: '23:00:00',
    shiftMalamOut: '07:00:00',
    shiftStaffIn: '08:00:00',
    shiftStaffOut: '17:00:00',
    shiftChiefIn: '08:00:00',
    shiftChiefOut: '17:00:00',
    isActive: true,
    createdAt: '2026-11-29T00:00:00Z',
    updatedAt: '2026-11-29T00:00:00Z',
  };

  beforeEach(() => {
    dbMock = {
      query: jest.fn(),
      queryOne: jest.fn(),
      checkSiteGeofence: jest.fn(),
    };
    service = new SitesService(dbMock as any);
  });

  describe('create', () => {
    it('should reject empty site name', async () => {
      await expect(service.create({ name: '   ', latitude: -6.2, longitude: 106.8 })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject invalid GPS coordinates', async () => {
      await expect(
        service.create({ name: 'Site Invalid', latitude: 95, longitude: 106.8 }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.create({ name: 'Site NaN', latitude: Number.NaN, longitude: 106.8 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should create site with SOP fields and PostGIS ST_MakePoint(lon, lat)', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(sampleRow);

      const created = await service.create({
        name: 'Kantor Pusat Jakarta',
        code: 'HQJKT-1111',
        address: 'Jl. Jenderal Sudirman Kav. 10',
        city: 'Jakarta Selatan',
        facilityType: 'Kantor Pusat',
        picName: 'Budi Santoso',
        picPhone: '081234567890',
        operationalHours: '24 Jam (3 Shift)',
        latitude: -6.2088,
        longitude: 106.8456,
        geofenceRadiusMeters: 150,
      });

      expect(created.name).toBe('Kantor Pusat Jakarta');
      expect(created.facilityType).toBe('Kantor Pusat');
      expect(created.picName).toBe('Budi Santoso');
      expect(created.geofenceRadiusMeters).toBe(150);

      const [sql, params] = (dbMock.queryOne as jest.Mock).mock.calls[0];
      expect(sql).toContain('ST_SetSRID(ST_MakePoint(($11)::double precision, ($10)::double precision), 4326)');
      expect(params[9]).toBe(-6.2088); // lat ($10)
      expect(params[10]).toBe(106.8456); // lon ($11)
    });

    it('should throw ConflictException when site code already exists (PostgreSQL 23505)', async () => {
      const dupErr: any = new Error('duplicate key value violates unique constraint "sites_code_unique"');
      dupErr.code = '23505';
      (dbMock.queryOne as jest.Mock).mockRejectedValueOnce(dupErr);

      await expect(
        service.create({
          name: 'Site Duplikat',
          code: 'HQJKT-1111',
          latitude: -6.2088,
          longitude: 106.8456,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update & remove', () => {
    it('should throw NotFoundException when updating non-existent site', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(null);
      await expect(service.update('missing-id', { name: 'Baru' })).rejects.toThrow(NotFoundException);
    });

    it('should throw ConflictException when updating site to an existing code (PostgreSQL 23505)', async () => {
      const dupErr: any = new Error('duplicate key value violates unique constraint "sites_code_unique"');
      dupErr.code = '23505';
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(sampleRow)
        .mockRejectedValueOnce(dupErr);

      await expect(
        service.update(sampleRow.id, { code: 'USED-CODE' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should update site fields and coordinates', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(sampleRow) // findById
        .mockResolvedValueOnce({ ...sampleRow, name: 'Kantor Pusat Update', geofenceRadiusMeters: 200 });

      const updated = await service.update(sampleRow.id, {
        name: 'Kantor Pusat Update',
        geofenceRadiusMeters: 200,
      });

      expect(updated.name).toBe('Kantor Pusat Update');
      expect(updated.geofenceRadiusMeters).toBe(200);
    });

    it('should soft-delete site via remove()', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(sampleRow);
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      const res = await service.remove(sampleRow.id);
      expect(res).toEqual({ id: sampleRow.id, deleted: true });
      expect(dbMock.query).toHaveBeenCalledWith(
        expect.stringContaining('is_active = false'),
        [sampleRow.id],
      );
    });
  });

  describe('verifyGeofence (PostGIS boundary checks)', () => {
    it('should validate inside radius (d < R -> valid)', async () => {
      (dbMock.checkSiteGeofence as jest.Mock).mockResolvedValueOnce({
        isWithin: true,
        distanceMeters: 42.5,
        siteName: sampleRow.name,
        geofenceRadiusMeters: 100,
      });

      const res = await service.verifyGeofence(sampleRow.id, -6.2089, 106.8457);
      expect(res.isWithin).toBe(true);
      expect(res.distanceMeters).toBeLessThan(res.geofenceRadiusMeters);
    });

    it('should validate boundary tolerance (d = R -> valid)', async () => {
      (dbMock.checkSiteGeofence as jest.Mock).mockResolvedValueOnce({
        isWithin: true,
        distanceMeters: 100,
        siteName: sampleRow.name,
        geofenceRadiusMeters: 100,
      });

      const res = await service.verifyGeofence(sampleRow.id, -6.2097, 106.8456);
      expect(res.isWithin).toBe(true);
      expect(res.distanceMeters).toBe(res.geofenceRadiusMeters);
    });

    it('should reject outside geofence (d > R -> invalid)', async () => {
      (dbMock.checkSiteGeofence as jest.Mock).mockResolvedValueOnce({
        isWithin: false,
        distanceMeters: 215.3,
        siteName: sampleRow.name,
        geofenceRadiusMeters: 100,
      });

      const res = await service.verifyGeofence(sampleRow.id, -6.211, 106.8456);
      expect(res.isWithin).toBe(false);
      expect(res.distanceMeters).toBeGreaterThan(res.geofenceRadiusMeters);
    });

    it('should reject invalid coordinates before querying PostGIS', async () => {
      await expect(service.verifyGeofence(sampleRow.id, -99, 200)).rejects.toThrow(
        BadRequestException,
      );
      expect(dbMock.checkSiteGeofence).not.toHaveBeenCalled();
    });
  });
});
