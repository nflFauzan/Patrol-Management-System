import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CreateCheckpointDto } from '../checkpoints/dto/create-checkpoint.dto';
import { UpdateCheckpointDto } from '../checkpoints/dto/update-checkpoint.dto';
import { SitesService } from './sites.service';
import { UsersService } from '../users/users.service';
import { PostgresExceptionFilter } from '../../common/filters/postgres-exception.filter';

describe('Data Master Audit Remediation — Backend Unit Tests', () => {
  describe('P0-02: Checkpoint DTO UUID validation accepts deterministic seed UUIDs', () => {
    it('accepts seed UUID 11111111-1111-1111-1111-111111111111 on CreateCheckpointDto', async () => {
      const dto = plainToInstance(CreateCheckpointDto, {
        siteId: '11111111-1111-1111-1111-111111111111',
        category: 'Security',
        name: 'Pos Gerbang Utama',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('accepts seed UUID 22222222-2222-2222-2222-222222222222 on UpdateCheckpointDto', async () => {
      const dto = plainToInstance(UpdateCheckpointDto, {
        siteId: '22222222-2222-2222-2222-222222222222',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('rejects non-UUID siteId values', async () => {
      const dto = plainToInstance(CreateCheckpointDto, {
        siteId: 'invalid-site-id',
        category: 'Security',
        name: 'Pos Uji',
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'siteId')).toBe(true);
    });
  });

  describe('P1-02 / P1-03 / P1-04: SitesService validation, UUID guard, and permanent delete', () => {
    const createMockDb = () => ({
      query: jest.fn().mockResolvedValue([]),
      queryOne: jest.fn().mockResolvedValue(null),
      checkSiteGeofence: jest.fn(),
    });

    it('throws NotFoundException (not 500) on non-UUID site id', async () => {
      const db = createMockDb();
      const service = new SitesService(db as any);
      await expect(service.findById('invalid-id-999')).rejects.toThrow(NotFoundException);
      expect(db.queryOne).not.toHaveBeenCalled();
    });

    it('rejects invalid PIC phone strings like abc-12 or 4-digit 0858', async () => {
      const db = createMockDb();
      const service = new SitesService(db as any);

      await expect(
        service.create({
          name: 'Area Uji',
          city: 'Bogor',
          address: 'Jl. Uji 1',
          picPhone: 'abc-12',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.create({
          name: 'Area Uji',
          city: 'Bogor',
          address: 'Jl. Uji 1',
          picPhone: '0858',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects out-of-range geofence radius instead of silent clamping', async () => {
      const db = createMockDb();
      const service = new SitesService(db as any);

      await expect(
        service.create({
          name: 'Area Uji',
          city: 'Bogor',
          address: 'Jl. Uji 1',
          geofenceRadiusMeters: 5,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.create({
          name: 'Area Uji',
          city: 'Bogor',
          address: 'Jl. Uji 1',
          geofenceRadiusMeters: 9000,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks permanent delete if site has operational history', async () => {
      const db = createMockDb();
      const siteId = '11111111-1111-1111-1111-111111111111';
      db.queryOne
        .mockResolvedValueOnce({
          id: siteId,
          code: 'KANTOR-1',
          name: 'Kantor Pusat',
          address: 'Bogor',
          city: 'Bogor',
          facility_type: 'Kantor',
          latitude: -6.56,
          longitude: 106.81,
          geofence_radius_meters: 100,
          is_active: false,
        })
        .mockResolvedValueOnce({
          attendance_count: '3',
          patrol_count: '0',
          sos_count: '0',
          cleaning_count: '0',
          driver_count: '0',
        });

      const service = new SitesService(db as any);
      await expect(service.remove(siteId, true)).rejects.toThrow(BadRequestException);
    });

    it('performs permanent delete when site has zero operational history', async () => {
      const db = createMockDb();
      const siteId = '908496fd-6b3e-4fef-9abc-ab0a291d28d9';
      db.queryOne
        .mockResolvedValueOnce({
          id: siteId,
          code: 'QA-1',
          name: '[QA-TEST]',
          address: 'Bogor',
          city: 'Bogor',
          facility_type: 'Kantor',
          latitude: -6.2,
          longitude: 106.8,
          geofence_radius_meters: 100,
          is_active: false,
        })
        .mockResolvedValueOnce({
          attendance_count: '0',
          patrol_count: '0',
          sos_count: '0',
          cleaning_count: '0',
          driver_count: '0',
        });

      const service = new SitesService(db as any);
      const res = await service.remove(siteId, true);
      expect(res).toEqual({ id: siteId, deleted: true, permanent: true });
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM sites WHERE id = $1'),
        [siteId],
      );
    });
  });

  describe('P1-01 & P1-02: UsersService preserves multiSiteIds on isActive toggle & rejects non-UUID', () => {
    it('throws NotFoundException on non-UUID user id', async () => {
      const db = { query: jest.fn(), queryOne: jest.fn() };
      const service = new UsersService(db as any);
      await expect(service.findById('invalid-id-999')).rejects.toThrow(NotFoundException);
      expect(db.queryOne).not.toHaveBeenCalled();
    });

    it('reloads joined site assignments after toggling isActive without siteId in payload', async () => {
      const userId = 'ec9acd7b-699f-456e-a342-e20a979e735b';
      const siteId = '11111111-1111-1111-1111-111111111111';
      const db = {
        query: jest.fn().mockResolvedValue([]),
        queryOne: jest
          .fn()
          // 1. existing lookup in update()
          .mockResolvedValueOnce({
            id: userId,
            username: 'qa_test',
            full_name: 'QA User',
            role: 'SECURITY',
            division: 'SECURITY',
            is_active: true,
          })
          // 2. UPDATE users ... RETURNING (no multi_site_ids column)
          .mockResolvedValueOnce({
            id: userId,
            username: 'qa_test',
            full_name: 'QA User',
            role: 'SECURITY',
            division: 'SECURITY',
            is_active: false,
          })
          // 3. findById() reload with joined sites
          .mockResolvedValueOnce({
            id: userId,
            username: 'qa_test',
            full_name: 'QA User',
            role: 'SECURITY',
            division: 'SECURITY',
            is_active: false,
            site_id: siteId,
            site_name: 'Kantor Pusat & Operasional Bogor',
            multi_site_ids: [siteId],
            site_names: ['Kantor Pusat & Operasional Bogor'],
          }),
      };

      const service = new UsersService(db as any);
      const updated = await service.update(userId, { isActive: false });
      expect(updated.isActive).toBe(false);
      expect(updated.siteId).toBe(siteId);
      expect(updated.multiSiteIds).toEqual([siteId]);
      expect(updated.siteNames).toEqual(['Kantor Pusat & Operasional Bogor']);
    });
  });

  describe('P1-02: PostgresExceptionFilter converts 22P02 to HTTP 400', () => {
    it('returns 400 Bad Request for PostgreSQL 22P02 error', () => {
      const filter = new PostgresExceptionFilter();
      const send = jest.fn();
      const status = jest.fn().mockReturnValue({ send });
      const host = {
        switchToHttp: () => ({
          getResponse: () => ({ status }),
        }),
      } as any;

      filter.catch({ code: '22P02', message: 'invalid input syntax for type uuid' }, host);
      expect(status).toHaveBeenCalledWith(400);
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });
});
