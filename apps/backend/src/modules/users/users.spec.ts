import { UsersService } from './users.service';
import { DatabaseService } from '../../database/database.service';
import { UnauthorizedException, NotFoundException, BadRequestException } from '@nestjs/common';
import { UserRole, Division, SecurityRank } from '@patrol/types';
import * as bcrypt from 'bcryptjs';

describe('UsersService (Data Induk Personil & Security Parity)', () => {
  let service: UsersService;
  let dbMock: Partial<DatabaseService>;

  beforeEach(() => {
    dbMock = {
      queryOne: jest.fn(),
      query: jest.fn(),
    };

    service = new UsersService(dbMock as any);
  });

  describe('TC-USR-01: Create Personnel with Payroll & Rank', () => {
    it('should create user with bcrypt hash and payroll settings', async () => {
      (dbMock.queryOne as jest.Mock)
        // check username exists -> null
        .mockResolvedValueOnce(null)
        // insert user returning
        .mockResolvedValueOnce({
          id: 'usr-new-001',
          username: 'satpam_baru',
          full_name: 'Budi Santoso',
          email: 'budi@patrol.local',
          phone: '08123456789',
          role: UserRole.SECURITY_OFFICER,
          division: Division.SECURITY,
          security_rank: SecurityRank.ANGGOTA,
          working_hours_per_day: 8,
          gaji_pokok: 4500000,
          tunjangan: 500000,
          lembur_per_jam: 30000,
          potongan_bpjs: 100000,
          potongan_alpa: 150000,
          potongan_lupa_absen: 50000,
          site_id: 'site-001',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

      const result = await service.create({
        username: 'satpam_baru',
        password: 'password123',
        fullName: 'Budi Santoso',
        email: 'budi@patrol.local',
        phone: '08123456789',
        role: UserRole.SECURITY_OFFICER,
        division: Division.SECURITY,
        securityRank: SecurityRank.ANGGOTA,
        workingHoursPerDay: 8,
        gajiPokok: 4500000,
        tunjangan: 500000,
        lemburPerJam: 30000,
        potonganBpjs: 100000,
        potonganAlpa: 150000,
        potonganLupaAbsen: 50000,
        siteId: 'site-001',
      });

      expect(result).toBeDefined();
      expect(result.id).toBe('usr-new-001');
      expect(result.gajiPokok).toBe(4500000);
      expect(result.securityRank).toBe(SecurityRank.ANGGOTA);
      expect(dbMock.queryOne).toHaveBeenCalled();
    });

    it('should throw BadRequestException if username already exists', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({ id: 'existing-id' });

      await expect(
        service.create({
          username: 'existing_user',
          password: 'password123',
          fullName: 'Duplicate User',
          phone: '0811',
          role: UserRole.SECURITY_OFFICER,
          division: Division.SECURITY,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('TC-USR-02: Delete Personnel with Admin Password Verification', () => {
    it('should successfully delete user when admin password is correct', async () => {
      const adminPasswordHash = await bcrypt.hash('adminSecret123', 10);

      // 1. query admin user
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({
          id: 'admin-001',
          username: 'superadmin',
          password_hash: adminPasswordHash,
          role: UserRole.ADMIN_SUPER,
        })
        // 2. query target user to delete
        .mockResolvedValueOnce({
          id: 'usr-target-001',
          full_name: 'Target Personil',
        });

      // 3. delete queries
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      const result = await service.verifyAndDeleteUser({
        adminId: 'admin-001',
        targetUserId: 'usr-target-001',
        passwordConfirm: 'adminSecret123',
      });

      expect(result.success).toBe(true);
      expect(result.message).toContain('berhasil dihapus');
      expect(dbMock.query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM users'), ['usr-target-001']);
    });

    it('should throw UnauthorizedException when admin password is wrong', async () => {
      const adminPasswordHash = await bcrypt.hash('adminSecret123', 10);

      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'admin-001',
        username: 'superadmin',
        password_hash: adminPasswordHash,
        role: UserRole.ADMIN_SUPER,
      });

      await expect(
        service.verifyAndDeleteUser({
          adminId: 'admin-001',
          targetUserId: 'usr-target-001',
          passwordConfirm: 'wrongPassword',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw NotFoundException if target user does not exist', async () => {
      const adminPasswordHash = await bcrypt.hash('adminSecret123', 10);

      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({
          id: 'admin-001',
          password_hash: adminPasswordHash,
        })
        .mockResolvedValueOnce(null); // target user not found

      await expect(
        service.verifyAndDeleteUser({
          adminId: 'admin-001',
          targetUserId: 'non-existent',
          passwordConfirm: 'adminSecret123',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('MON-02: findAll & findById Deduplication for Multi-Site Users', () => {
    it('should group by u.id only (not usa.site_id) and return siteName without duplicate user rows', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        {
          id: 'usr-multi-001',
          username: 'satpamtest',
          full_name: 'Ahmad Fauzi',
          role: UserRole.SECURITY_OFFICER,
          division: Division.SECURITY,
          site_id: 'site-1',
          site_name: 'Kantor Pusat & Operasional Bogor',
          multi_site_ids: ['site-1', 'site-2'],
          is_active: true,
        },
      ]);

      const result = await service.findAll({ siteId: 'site-1' });
      const [sql, params] = (dbMock.query as jest.Mock).mock.calls[0];

      expect(sql).toMatch(/GROUP BY\s+u\.id\b/i);
      expect(sql).not.toMatch(/GROUP BY\s+u\.id\s*,\s*usa\.site_id/i);
      expect(sql).toContain('EXISTS');
      expect(params).toEqual(['site-1']);
      expect(result).toHaveLength(1);
      expect((result[0] as any).siteName).toBe('Kantor Pusat & Operasional Bogor');
      expect(result[0].multiSiteIds).toEqual(['site-1', 'site-2']);
    });
  });

  describe('TC-USR-03: Profile Photo Upload & Consistent Update Parity', () => {
    const prevPersist = process.env.PERSIST_PHOTOS_INLINE;

    beforeEach(() => {
      process.env.PERSIST_PHOTOS_INLINE = 'true';
    });

    afterEach(() => {
      if (prevPersist === undefined) {
        delete process.env.PERSIST_PHOTOS_INLINE;
      } else {
        process.env.PERSIST_PHOTOS_INLINE = prevPersist;
      }
    });

    it('should persist valid image Data URI on create and normalize it in response', async () => {
      const sampleDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'usr-photo-001',
          username: 'petugas_foto',
          full_name: 'Petugas Foto',
          role: UserRole.SECURITY_OFFICER,
          division: Division.SECURITY,
          security_rank: SecurityRank.KOMANDAN,
          photo_key: sampleDataUri,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

      const result = await service.create({
        username: 'petugas_foto',
        password: 'password123',
        fullName: 'Petugas Foto',
        role: UserRole.SECURITY_OFFICER,
        division: Division.SECURITY,
        securityRank: SecurityRank.KOMANDAN,
        avatarUrl: sampleDataUri,
      });

      const insertCallArgs = (dbMock.queryOne as jest.Mock).mock.calls[1][1];
      expect(insertCallArgs[14]).toBe(sampleDataUri);
      expect(result.avatarUrl).toBe(sampleDataUri);
    });

    it('should reject non-image MIME Data URI and store null for photo_key', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: 'usr-bad-photo',
          username: 'bad_photo',
          full_name: 'Bad Photo',
          role: UserRole.CLEANER,
          division: Division.CLEANING,
          photo_key: null,
          is_active: true,
        });

      const result = await service.create({
        username: 'bad_photo',
        password: 'password123',
        fullName: 'Bad Photo',
        role: UserRole.CLEANER,
        division: Division.CLEANING,
        avatarUrl: 'data:text/plain;base64,SGVsbG8=',
      });

      const insertCallArgs = (dbMock.queryOne as jest.Mock).mock.calls[1][1];
      expect(insertCallArgs[14]).toBeNull();
      expect(result.avatarUrl).toBeNull();
    });

    it('should update all personnel fields, photo, status, and hashed password consistently', async () => {
      const updatedPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({ id: 'usr-edit-001' }) // existing check
        .mockResolvedValueOnce({
          id: 'usr-edit-001',
          username: 'petugas_edit',
          full_name: 'Nama Baru',
          phone_number: '081299998888',
          role: UserRole.SECURITY_OFFICER,
          division: Division.SECURITY,
          security_rank: SecurityRank.CHIEF,
          working_hours_per_day: 12,
          gaji_pokok: 5500000,
          tunjangan: 750000,
          lembur_per_jam: 35000,
          potongan_bpjs: 120000,
          potongan_alpa: 200000,
          potongan_lupa_absen: 50000,
          photo_key: updatedPhoto,
          is_active: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      (dbMock.query as jest.Mock).mockResolvedValue([]);

      const result = await service.update('usr-edit-001', {
        fullName: 'Nama Baru',
        phone: '081299998888',
        role: UserRole.SECURITY_OFFICER,
        division: Division.SECURITY,
        securityRank: SecurityRank.CHIEF,
        workingHoursPerDay: 12,
        gajiPokok: 5500000,
        tunjangan: 750000,
        lemburPerJam: 35000,
        potonganBpjs: 120000,
        potonganAlpa: 200000,
        potonganLupaAbsen: 50000,
        siteId: 'site-002',
        avatarUrl: updatedPhoto,
        isActive: false,
        password: 'newPassword123',
      });

      expect(result.fullName).toBe('Nama Baru');
      expect(result.phone).toBe('081299998888');
      expect(result.securityRank).toBe(SecurityRank.CHIEF);
      expect(result.workingHoursPerDay).toBe(12);
      expect(result.isActive).toBe(false);
      expect(result.avatarUrl).toBe(updatedPhoto);

      const updateCall = (dbMock.queryOne as jest.Mock).mock.calls[1];
      const updateSql: string = updateCall[0];
      const updateParams: any[] = updateCall[1];
      expect(updateSql).toContain('photo_key =');
      expect(updateSql).toContain('is_active =');
      expect(updateSql).toContain('password_hash =');
      const hashedInParams = updateParams.find((p) => typeof p === 'string' && p.startsWith('$2'));
      expect(hashedInParams).toBeDefined();
      expect(await bcrypt.compare('newPassword123', hashedInParams)).toBe(true);
    });
  });
});
