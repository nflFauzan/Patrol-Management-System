import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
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

  describe('Dynamic Site Shifts, Detail & ADMIN_AREA Scope Guard', () => {
    it('should reject create when shifts array is explicitly empty or contains unnamed shift', async () => {
      await expect(
        service.create({
          name: 'Gudang Baru',
          latitude: -6.2,
          longitude: 106.8,
          shifts: [],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.create({
          name: 'Gudang Baru',
          latitude: -6.2,
          longitude: 106.8,
          shifts: [{ name: '   ', startTime: '07:00', endTime: '15:00', targetRoles: [] }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should create default 3 shifts (Pagi, Siang, Malam) in site_shifts when shifts omitted', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(sampleRow);
      (dbMock.query as jest.Mock).mockResolvedValue([]);

      const created = await service.create({
        name: 'Kantor Pusat Jakarta',
        latitude: -6.2088,
        longitude: 106.8456,
      });

      expect(created.shifts).toHaveLength(3);
      expect(created.shifts?.map((s) => s.name)).toEqual(['Shift Pagi', 'Shift Siang', 'Shift Malam']);
      expect(dbMock.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO site_shifts'),
        expect.any(Array),
      );
    });

    it('should save custom role-targeted shifts in site_shifts on create', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(sampleRow);
      (dbMock.query as jest.Mock).mockResolvedValue([]);

      const created = await service.create({
        name: 'Pabrik Cikarang',
        latitude: -6.2,
        longitude: 107.1,
        shifts: [
          { name: 'Shift CS Pagi', startTime: '06:00', endTime: '14:00', targetRoles: ['CLEANER'] },
          { name: 'Shift Security Pagi', startTime: '07:00', endTime: '15:00', targetRoles: ['SECURITY_OFFICER'] },
        ],
      });

      expect(created.shifts).toHaveLength(2);
      expect(created.shifts?.[0].targetRoles).toEqual(['CLEANER']);
    });

    it('should deny ADMIN_AREA when not assigned to target site (Horizontal IDOR Guard)', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.assertUserCanManageSite(sampleRow.id, {
          id: 'admin-area-1',
          role: 'ADMIN_AREA' as any,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow ADMIN_SUPER and OPS_MANAGER to manage any site without assignment check', async () => {
      await expect(
        service.assertUserCanManageSite(sampleRow.id, {
          id: 'super-1',
          role: 'ADMIN_SUPER' as any,
        }),
      ).resolves.toBeUndefined();

      await expect(
        service.assertUserCanManageSite(sampleRow.id, {
          id: 'ops-1',
          role: 'OPS_MANAGER' as any,
        }),
      ).resolves.toBeUndefined();

      expect(dbMock.queryOne).not.toHaveBeenCalled();
    });

    it('should return site detail with shifts, checkpoints, and personnel via getDetail()', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(sampleRow);
      (dbMock.query as jest.Mock)
        .mockResolvedValueOnce([
          {
            id: 'sh-1',
            siteId: sampleRow.id,
            name: 'Shift Pagi',
            startTime: '07:00:00',
            endTime: '15:00:00',
            targetRoles: [],
            sortOrder: 0,
            isActive: true,
          },
        ])
        .mockResolvedValueOnce([{ id: 'cp-1', name: 'Pos Gerbang', qrCodeToken: '1001' }])
        .mockResolvedValueOnce([{ id: 'u-1', fullName: 'Ahmad', username: 'ahmad', role: 'SECURITY_OFFICER' }]);

      const detail = await service.getDetail(sampleRow.id);
      expect(detail.site.id).toBe(sampleRow.id);
      expect(detail.site.shifts).toHaveLength(1);
      expect(detail.checkpoints).toHaveLength(1);
      expect(detail.personnel).toHaveLength(1);
    });

    it('should return active roles from roles table via getShiftRoleOptions()', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        { code: 'SECURITY_OFFICER', name: 'Security Officer' },
        { code: 'CLEANER', name: 'Cleaning Service' },
      ]);

      const roles = await service.getShiftRoleOptions();
      expect(roles).toHaveLength(2);
      expect(roles[0].code).toBe('SECURITY_OFFICER');
    });
  });
});
