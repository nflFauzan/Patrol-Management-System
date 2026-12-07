import { CheckpointsService } from './checkpoints.service';
import { DatabaseService } from '../../database/database.service';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

describe('CheckpointsService (Checkpoint & QR Management)', () => {
  let service: CheckpointsService;
  let dbMock: Partial<DatabaseService>;

  beforeEach(() => {
    dbMock = {
      query: jest.fn(),
      queryOne: jest.fn(),
    };

    service = new CheckpointsService(dbMock as any);
  });

  describe('findByQrToken', () => {
    it('TC-CHK-01: should return checkpoint when QR code token exists', async () => {
      const mockCheckpoint = {
        id: 'cp-01',
        siteId: 'site-01',
        qrCodeToken: 'QR-HQ-GATE-01',
        category: 'Security',
        name: 'Pos Utama Gerbang Masuk',
        locationDetail: 'Gate A',
        taskDescription: 'Cek identitas tamu',
        latitude: -6.2215,
        longitude: 106.8055,
        allowedDistanceMeters: 100,
        isActive: true,
        createdAt: '2026-10-12T00:00:00Z',
        updatedAt: '2026-10-12T00:00:00Z',
      };

      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(mockCheckpoint);

      const result = await service.findByQrToken('QR-HQ-GATE-01');

      expect(result).toBeDefined();
      expect(result.id).toBe('cp-01');
      expect(result.qrCodeToken).toBe('QR-HQ-GATE-01');
      expect(result.name).toBe('Pos Utama Gerbang Masuk');
      expect(result.latitude).toBe(-6.2215);
      expect(result.longitude).toBe(106.8055);
    });

    it('TC-CHK-02: should throw NotFoundException when QR code token is not found', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(service.findByQrToken('NON-EXISTENT-QR')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('TC-CHK-02B: should return all active checkpoints with site names', async () => {
      const mockList = [
        {
          id: 'cp-01',
          siteId: 'site-01',
          siteName: 'Kantor Pusat Bogor',
          qrCodeToken: 'QR-01',
          category: 'Security',
          name: 'Pos Gate',
          latitude: -6.56,
          longitude: 106.81,
          allowedDistanceMeters: 100,
          isActive: true,
          createdAt: '2026-10-12T00:00:00Z',
          updatedAt: '2026-10-12T00:00:00Z',
        },
      ];
      (dbMock.query as jest.Mock).mockResolvedValueOnce(mockList);

      const result = await service.findAll();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Pos Gate');
      expect(result[0].latitude).toBe(-6.56);
    });
  });

  describe('create', () => {
    it('TC-CHK-03: should insert and return newly created checkpoint', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({ id: 'site-01', code: 'HQ' }) // for ensureActiveSite
        .mockResolvedValueOnce({ id: 'cp-new-01' }) // for INSERT RETURNING id
        .mockResolvedValueOnce({
          id: 'cp-new-01',
          siteId: 'site-01',
          siteName: 'Kantor Pusat',
          qrCodeToken: 'QR-NEW-01',
          category: 'Security',
          name: 'Pos Timur',
          locationDetail: 'Pintu Samping',
          taskDescription: 'Patroli berkala',
          assetType: 'General Asset',
          latitude: -6.2215,
          longitude: 106.8055,
          allowedDistanceMeters: 100,
          isActive: true,
          createdAt: '2026-10-12T00:00:00Z',
          updatedAt: '2026-10-12T00:00:00Z',
        }); // for findById

      const result = await service.create({
        siteId: 'site-01',
        qrCodeToken: 'QR-NEW-01',
        name: 'Pos Timur',
        category: 'Security',
        locationDetail: 'Pintu Samping',
        taskDescription: 'Patroli berkala',
      });

      expect(result).toBeDefined();
      expect(result.id).toBe('cp-new-01');
      expect(result.name).toBe('Pos Timur');
      expect(dbMock.queryOne).toHaveBeenCalledTimes(3);
    });
  });

  describe('bulkImport', () => {
    it('TC-CHK-04: should successfully import multiple valid checkpoints', async () => {
      (dbMock.query as jest.Mock)
        .mockResolvedValueOnce([
          { id: 'site-01', name: 'Site Proyek Demo' },
        ]) // for sites query
        .mockResolvedValueOnce({ rowCount: 1 }) // for item 1 insert
        .mockResolvedValueOnce({ rowCount: 1 }); // for item 2 insert

      const items = [
        {
          namaAset: 'Pos Barat',
          kategori: 'Security',
          lokasi: 'Pintu Barat',
          siteCodeOrName: 'Site Proyek Demo',
          qrPayload: 'QR-POS-BARAT',
        },
        {
          namaAset: 'Toilet Lantai 2',
          kategori: 'Cleaning Service',
          lokasi: 'Lantai 2',
          siteCodeOrName: 'Site Proyek Demo',
          qrPayload: 'QR-TOILET-L2',
        },
      ];

      const result = await service.bulkImport(items);

      expect(result.importedCount).toBe(2);
      expect(result.errors).toHaveLength(0);
    });

    it('TC-CHK-05: should catch error and report in errors array when site is not found', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]); // no sites returned

      const items = [
        {
          namaAset: 'Pos Invalid',
          siteCodeOrName: 'Unknown Site',
        },
      ];

      const result = await service.bulkImport(items);

      expect(result.importedCount).toBe(0);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('not found');
    });
  });

  describe('getImportTemplate', () => {
    it('TC-CHK-06: should return CSV template header and sample row', () => {
      const template = service.getImportTemplate();
      expect(template).toContain('namaAset,kategori,lokasi,deskripsiTugas,jenisAset,siteCodeOrName');
      expect(template).toContain('Pos Gerbang Utama');
    });
  });

  describe('findAll with structured filters', () => {
    it('TC-CHK-07: should filter by siteId, category, and search safely', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);
      await service.findAll({
        siteId: '11111111-1111-1111-1111-111111111111',
        category: 'Driver',
        search: 'Pool',
      });

      expect(dbMock.query).toHaveBeenCalledTimes(1);
      const [sql, params] = (dbMock.query as jest.Mock).mock.calls[0];
      expect(sql).toContain('c.site_id =');
      expect(sql).toContain('c.category =');
      expect(sql).toContain('ILIKE');
      expect(params).toContain('11111111-1111-1111-1111-111111111111');
      expect(params).toContain('Driver');
      expect(params).toContain('%Pool%');
    });
  });

  describe('create validation and token generation', () => {
    it('TC-CHK-08: should auto-generate qrCodeToken when omitted and verify active site exists', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({ id: 'site-01', code: 'HQ' })
        .mockResolvedValueOnce({ id: 'cp-auto-01' })
        .mockResolvedValueOnce({
          id: 'cp-auto-01',
          siteId: 'site-01',
          siteName: 'Kantor Pusat',
          qrCodeToken: 'QR-HQ-AUTO12',
          category: 'Driver',
          name: 'Pool Armada Barat',
          locationDetail: 'Parkir Truk',
          taskDescription: 'Cek KM dan segel',
          assetType: 'General Asset',
          latitude: -6.22,
          longitude: 106.8,
          allowedDistanceMeters: 100,
          isActive: true,
          createdAt: '2026-10-12T00:00:00Z',
          updatedAt: '2026-10-12T00:00:00Z',
        });

      const result = await service.create({
        siteId: 'site-01',
        category: 'Driver',
        name: 'Pool Armada Barat',
        locationDetail: 'Parkir Truk',
        taskDescription: 'Cek KM dan segel',
      });

      expect(result.id).toBe('cp-auto-01');
      const insertCall = (dbMock.queryOne as jest.Mock).mock.calls[1];
      expect(insertCall[1][1]).toMatch(/^QR-HQ-/);
    });

    it('TC-CHK-09: should throw BadRequestException when siteId does not exist or is inactive', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.create({
          siteId: 'missing-site',
          category: 'Security',
          name: 'Pos Invalid',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('TC-CHK-10: should throw ConflictException on duplicate qrCodeToken (PG 23505)', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({ id: 'site-01', code: 'HQ' })
        .mockRejectedValueOnce({ code: '23505', message: 'duplicate key value violates unique constraint' });

      await expect(
        service.create({
          siteId: 'site-01',
          qrCodeToken: 'QR-DUP-01',
          category: 'Security',
          name: 'Pos Duplikat',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('update and soft-delete', () => {
    it('TC-CHK-11: should update allowed fields without mutating qrCodeToken and validate new siteId', async () => {
      const existing = {
        id: 'cp-01',
        siteId: 'site-01',
        siteName: 'Site A',
        qrCodeToken: 'QR-FIXED-01',
        category: 'Security',
        name: 'Pos Lama',
        latitude: -6.2,
        longitude: 106.8,
        allowedDistanceMeters: 100,
        isActive: true,
        createdAt: '2026-10-12T00:00:00Z',
        updatedAt: '2026-10-12T00:00:00Z',
      };
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'site-02', code: 'S2' })
        .mockResolvedValueOnce({ ...existing, siteId: 'site-02', name: 'Pos Baru' });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      const updated = await service.update('cp-01', {
        siteId: 'site-02',
        name: 'Pos Baru',
        taskDescription: 'SOP Baru',
      });

      expect(updated.name).toBe('Pos Baru');
      expect(updated.qrCodeToken).toBe('QR-FIXED-01');
      const [updateSql] = (dbMock.query as jest.Mock).mock.calls[0];
      expect(updateSql).not.toContain('qr_code_token =');
    });

    it('TC-CHK-12: remove should soft-delete checkpoint (is_active = false)', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'cp-01',
        siteId: 'site-01',
        qrCodeToken: 'QR-01',
        category: 'Security',
        name: 'Pos 1',
        latitude: -6.2,
        longitude: 106.8,
        allowedDistanceMeters: 100,
        isActive: true,
        createdAt: '2026-10-12T00:00:00Z',
        updatedAt: '2026-10-12T00:00:00Z',
      });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      const res = await service.remove('cp-01');
      expect(res).toEqual({ deleted: true, id: 'cp-01' });
      const [delSql, delParams] = (dbMock.query as jest.Mock).mock.calls[0];
      expect(delSql).toContain('is_active = false');
      expect(delParams).toEqual(['cp-01']);
    });

    it('TC-CHK-13: findByQrToken should resolve full deep-link URL payload via parseCheckpointQrPayload', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'cp-01',
        siteId: 'site-01',
        siteName: 'Kantor Pusat',
        qrCodeToken: 'QR-HQ-999',
        category: 'Cleaning Service',
        name: 'Toilet Lobby',
        latitude: -6.2,
        longitude: 106.8,
        allowedDistanceMeters: 100,
        isActive: true,
        createdAt: '2026-10-12T00:00:00Z',
        updatedAt: '2026-10-12T00:00:00Z',
      });

      const res = await service.findByQrToken('https://patrol-management-system.pages.dev/patrol-scan?code=QR-HQ-999');
      expect(res.qrCodeToken).toBe('QR-HQ-999');
      const [, params] = (dbMock.queryOne as jest.Mock).mock.calls[0];
      expect(params).toEqual(['QR-HQ-999']);
    });
  });
});
