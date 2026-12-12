import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { Site, SiteDetailResponse, SiteRoleOption, SiteShift, UserRole } from '@patrol/types';

const SITE_SELECT_COLUMNS = `
  id,
  code,
  name,
  description,
  address,
  COALESCE(city, 'Indonesia') AS city,
  COALESCE(facility_type, 'Kantor') AS "facilityType",
  pic_name AS "picName",
  pic_phone AS "picPhone",
  operational_hours AS "operationalHours",
  ST_Y(coordinates::geometry) AS latitude,
  ST_X(coordinates::geometry) AS longitude,
  geofence_radius_meters AS "geofenceRadiusMeters",
  shift_pagi_in::text AS "shiftPagiIn",
  shift_pagi_out::text AS "shiftPagiOut",
  shift_siang_in::text AS "shiftSiangIn",
  shift_siang_out::text AS "shiftSiangOut",
  shift_malam_in::text AS "shiftMalamIn",
  shift_malam_out::text AS "shiftMalamOut",
  shift_staff_in::text AS "shiftStaffIn",
  shift_staff_out::text AS "shiftStaffOut",
  shift_chief_in::text AS "shiftChiefIn",
  shift_chief_out::text AS "shiftChiefOut",
  shift_pagi_in::text AS "shiftPagiMasuk",
  shift_pagi_out::text AS "shiftPagiPulang",
  shift_siang_in::text AS "shiftSiangMasuk",
  shift_siang_out::text AS "shiftSiangPulang",
  shift_malam_in::text AS "shiftMalamMasuk",
  shift_malam_out::text AS "shiftMalamPulang",
  shift_staff_in::text AS "shiftStafMasuk",
  shift_staff_out::text AS "shiftStafPulang",
  shift_chief_in::text AS "shiftChiefMasuk",
  shift_chief_out::text AS "shiftChiefPulang",
  is_active AS "isActive",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const DEFAULT_SITE_SHIFTS: SiteShift[] = [
  { name: 'Shift Pagi', startTime: '07:00:00', endTime: '15:00:00', targetRoles: [], sortOrder: 0 },
  { name: 'Shift Siang', startTime: '15:00:00', endTime: '23:00:00', targetRoles: [], sortOrder: 1 },
  { name: 'Shift Malam', startTime: '23:00:00', endTime: '07:00:00', targetRoles: [], sortOrder: 2 },
];

@Injectable()
export class SitesService implements OnModuleInit {
  constructor(private db: DatabaseService) { }

  async onModuleInit() {
    try {
      await this.db.query(`
        ALTER TABLE sites
          ADD COLUMN IF NOT EXISTS code VARCHAR(20),
          ADD COLUMN IF NOT EXISTS description TEXT,
          ADD COLUMN IF NOT EXISTS city VARCHAR(100) DEFAULT 'Indonesia',
          ADD COLUMN IF NOT EXISTS facility_type VARCHAR(50) DEFAULT 'Kantor',
          ADD COLUMN IF NOT EXISTS pic_name VARCHAR(120),
          ADD COLUMN IF NOT EXISTS pic_phone VARCHAR(30),
          ADD COLUMN IF NOT EXISTS operational_hours VARCHAR(100);
        UPDATE sites
        SET code = UPPER(SUBSTRING(REGEXP_REPLACE(name, '[^A-Za-z0-9]', '', 'g') FROM 1 FOR 7)) || '-' || SUBSTRING(id::text FROM 1 FOR 4)
        WHERE code IS NULL;

        CREATE TABLE IF NOT EXISTS site_shifts (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
          name VARCHAR(80) NOT NULL,
          start_time TIME NOT NULL,
          end_time TIME NOT NULL,
          target_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
          sort_order INT NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_site_shifts_site_id ON site_shifts(site_id, sort_order);

        INSERT INTO site_shifts (site_id, name, start_time, end_time, target_roles, sort_order)
        SELECT s.id, v.name, v.start_time, v.end_time, '[]'::jsonb, v.sort_order
        FROM sites s
        CROSS JOIN LATERAL (
          VALUES
            ('Shift Pagi', COALESCE(s.shift_pagi_in, '07:00:00'::time), COALESCE(s.shift_pagi_out, '15:00:00'::time), 0),
            ('Shift Siang', COALESCE(s.shift_siang_in, '15:00:00'::time), COALESCE(s.shift_siang_out, '23:00:00'::time), 1),
            ('Shift Malam', COALESCE(s.shift_malam_in, '23:00:00'::time), COALESCE(s.shift_malam_out, '07:00:00'::time), 2)
        ) AS v(name, start_time, end_time, sort_order)
        WHERE NOT EXISTS (
          SELECT 1 FROM site_shifts ss WHERE ss.site_id = s.id
        );
      `);
    } catch {
      // Ignore if DB lacks DDL permission or is offline during unit tests
    }
  }

  private mapRow(row: any, shifts?: SiteShift[]): Site {
    return {
      ...row,
      code: row.code || String(row.id).substring(0, 8).toUpperCase(),
      city: row.city || 'Indonesia',
      facilityType: row.facilityType || 'Kantor',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      geofenceRadiusMeters: Number(row.geofenceRadiusMeters ?? 100),
      shifts: shifts ?? row.shifts ?? [],
    };
  }

  private mapShiftRow(row: any): SiteShift {
    let parsedRoles: string[] = [];
    if (Array.isArray(row.targetRoles)) {
      parsedRoles = row.targetRoles.map((r: any) => String(r));
    } else if (typeof row.targetRoles === 'string') {
      try {
        const arr = JSON.parse(row.targetRoles);
        if (Array.isArray(arr)) parsedRoles = arr.map((r) => String(r));
      } catch {
        parsedRoles = [];
      }
    }
    return {
      id: row.id,
      siteId: row.siteId,
      name: row.name,
      startTime: String(row.startTime || '07:00:00'),
      endTime: String(row.endTime || '15:00:00'),
      targetRoles: parsedRoles,
      sortOrder: Number(row.sortOrder ?? 0),
      isActive: row.isActive !== false,
    };
  }

  private async loadShiftsMap(siteIds: string[]): Promise<Map<string, SiteShift[]>> {
    const map = new Map<string, SiteShift[]>();
    if (!siteIds.length) return map;

    const rows =
      (await this.db.query<any>(
        `SELECT
          id,
          site_id AS "siteId",
          name,
          start_time::text AS "startTime",
          end_time::text AS "endTime",
          target_roles AS "targetRoles",
          sort_order AS "sortOrder",
          is_active AS "isActive"
        FROM site_shifts
        WHERE site_id = ANY($1::uuid[]) AND is_active = true
        ORDER BY sort_order ASC, created_at ASC`,
        [siteIds],
      )) || [];

    for (const r of rows) {
      const mapped = this.mapShiftRow(r);
      const list = map.get(mapped.siteId!) || [];
      list.push(mapped);
      map.set(mapped.siteId!, list);
    }
    return map;
  }

  private validateCoordinates(lat: unknown, lon: unknown): { lat: number; lon: number } {
    const parsedLat = Number(lat);
    const parsedLon = Number(lon);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLon) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      throw new BadRequestException('Koordinat GPS latitude/longitude tidak valid');
    }
    return { lat: parsedLat, lon: parsedLon };
  }

  private sanitizeTime(value: string | undefined, fallback: string): string {
    if (!value) return fallback;
    const trimmed = value.trim();
    if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
    }
    return fallback;
  }

  private normalizeShiftsInput(shiftsInput?: SiteShift[]): SiteShift[] {
    if (shiftsInput === undefined) {
      return DEFAULT_SITE_SHIFTS.map((s) => ({ ...s, targetRoles: [] }));
    }
    if (!Array.isArray(shiftsInput) || shiftsInput.length === 0) {
      throw new BadRequestException('Minimal 1 shift kerja wajib dikonfigurasi.');
    }

    return shiftsInput.map((item, idx) => {
      const name = String(item?.name || '').trim();
      if (!name) {
        throw new BadRequestException(`Nama shift pada baris ke-${idx + 1} wajib diisi.`);
      }
      const targetRoles = Array.isArray(item.targetRoles)
        ? Array.from(new Set(item.targetRoles.map((r) => String(r).trim()).filter(Boolean)))
        : [];
      return {
        name: name.slice(0, 80),
        startTime: this.sanitizeTime(item.startTime, '07:00:00'),
        endTime: this.sanitizeTime(item.endTime, '15:00:00'),
        targetRoles,
        sortOrder: idx,
        isActive: item.isActive ?? true,
      };
    });
  }

  private async saveSiteShifts(siteId: string, shifts: SiteShift[]): Promise<SiteShift[]> {
    await this.db.query(`DELETE FROM site_shifts WHERE site_id = $1`, [siteId]);
    const saved: SiteShift[] = [];
    for (let i = 0; i < shifts.length; i++) {
      const s = shifts[i];
      await this.db.query(
        `INSERT INTO site_shifts (site_id, name, start_time, end_time, target_roles, sort_order, is_active)
         VALUES ($1, $2, $3::time, $4::time, $5::jsonb, $6, $7)`,
        [siteId, s.name, s.startTime, s.endTime, JSON.stringify(s.targetRoles || []), i, s.isActive ?? true],
      );
      saved.push({ ...s, siteId, sortOrder: i, isActive: s.isActive ?? true });
    }
    return saved;
  }

  private pickLegacyShiftTimes(shifts: SiteShift[], data: Partial<Site>, existing?: Site) {
    const findByKeyword = (kw: string) =>
      shifts.find((s) => s.name.toLowerCase().includes(kw));

    const pagi = findByKeyword('pagi') || shifts[0];
    const siang = findByKeyword('siang') || shifts[1] || pagi;
    const malam = findByKeyword('malam') || shifts[2] || siang;
    const staff = findByKeyword('staff') || findByKeyword('staf');
    const chief = findByKeyword('chief') || findByKeyword('danru');

    return {
      pagiIn: this.sanitizeTime(data.shiftPagiIn || data.shiftPagiMasuk || pagi?.startTime, existing?.shiftPagiIn || '07:00:00'),
      pagiOut: this.sanitizeTime(data.shiftPagiOut || data.shiftPagiPulang || pagi?.endTime, existing?.shiftPagiOut || '15:00:00'),
      siangIn: this.sanitizeTime(data.shiftSiangIn || data.shiftSiangMasuk || siang?.startTime, existing?.shiftSiangIn || '15:00:00'),
      siangOut: this.sanitizeTime(data.shiftSiangOut || data.shiftSiangPulang || siang?.endTime, existing?.shiftSiangOut || '23:00:00'),
      malamIn: this.sanitizeTime(data.shiftMalamIn || data.shiftMalamMasuk || malam?.startTime, existing?.shiftMalamIn || '23:00:00'),
      malamOut: this.sanitizeTime(data.shiftMalamOut || data.shiftMalamPulang || malam?.endTime, existing?.shiftMalamOut || '07:00:00'),
      staffIn: this.sanitizeTime(data.shiftStaffIn || data.shiftStafMasuk || staff?.startTime, existing?.shiftStaffIn || '08:00:00'),
      staffOut: this.sanitizeTime(data.shiftStaffOut || data.shiftStafPulang || staff?.endTime, existing?.shiftStaffOut || '17:00:00'),
      chiefIn: this.sanitizeTime(data.shiftChiefIn || data.shiftChiefMasuk || chief?.startTime, existing?.shiftChiefIn || '08:00:00'),
      chiefOut: this.sanitizeTime(data.shiftChiefOut || data.shiftChiefPulang || chief?.endTime, existing?.shiftChiefOut || '17:00:00'),
    };
  }

  private generateSiteCode(name: string, provided?: string | null): string {
    if (provided && provided.trim()) {
      return provided.trim().toUpperCase().slice(0, 20);
    }
    const prefix = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 7) || 'SITE';
    const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${suffix}`.slice(0, 20);
  }

  async assertUserCanManageSite(
    siteId: string,
    user?: { id?: string; role?: string },
  ): Promise<void> {
    if (!user || !user.role) {
      throw new ForbiddenException('Akses tidak diizinkan.');
    }
    const role = String(user.role).toUpperCase();
    if (
      role === UserRole.ADMIN_SUPER ||
      role === 'SUPER_ADMIN' ||
      role === UserRole.OPS_MANAGER
    ) {
      return;
    }
    if (role === UserRole.ADMIN_AREA && user.id) {
      const assigned = await this.db.queryOne(
        `SELECT 1 FROM user_site_assignments WHERE user_id = $1 AND site_id = $2 LIMIT 1`,
        [user.id, siteId],
      );
      if (assigned) return;
      throw new ForbiddenException(
        'Anda hanya dapat mengelola area/site yang berada dalam penugasan Anda.',
      );
    }
    throw new ForbiddenException('Peran Anda tidak memiliki izin untuk mengubah data area/site.');
  }

  async getShiftRoleOptions(): Promise<SiteRoleOption[]> {
    const rows =
      (await this.db.query<any>(
        `SELECT code, name FROM roles WHERE is_active = true ORDER BY is_system DESC, name ASC`,
      )) || [];
    return rows.map((r) => ({ code: String(r.code), name: String(r.name) }));
  }

  async findAll(includeInactive = false): Promise<Site[]> {
    const whereClause = includeInactive ? '' : 'WHERE is_active = true';
    const rows =
      (await this.db.query<any>(`
        SELECT ${SITE_SELECT_COLUMNS}
        FROM sites
        ${whereClause}
        ORDER BY name ASC
      `)) || [];

    const shiftsMap = await this.loadShiftsMap(rows.map((r) => r.id));
    return rows.map((r) => this.mapRow(r, shiftsMap.get(r.id) || []));
  }

  private static readonly UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  private validatePicPhone(picPhone?: string | null): string | null {
    const trimmed = picPhone?.trim() || '';
    if (!trimmed) return null;
    if (!/^[0-9+\-\s()]+$/.test(trimmed)) {
      throw new BadRequestException(
        'Nomor HP / WhatsApp PIC hanya boleh berisi angka dan simbol telepon (+, -, spasi).',
      );
    }
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 20) {
      throw new BadRequestException(
        'Nomor HP / WhatsApp PIC harus berisi 8 hingga 20 digit angka yang valid.',
      );
    }
    return trimmed;
  }

  private validateGeofenceRadius(rawRadius: unknown, fallback = 100): number {
    if (rawRadius === undefined || rawRadius === null || rawRadius === '') {
      return fallback;
    }
    const parsed = Number(rawRadius);
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 5000) {
      throw new BadRequestException('Radius geofence harus antara 20 hingga 5000 meter.');
    }
    return Math.round(parsed);
  }

  async findById(id: string): Promise<Site> {
    if (!id || !SitesService.UUID_REGEX.test(id)) {
      throw new NotFoundException(`Area dengan ID "${id}" tidak ditemukan.`);
    }
    const row = await this.db.queryOne<any>(
      `
      SELECT ${SITE_SELECT_COLUMNS}
      FROM sites
      WHERE id = $1
    `,
      [id],
    );

    if (!row) {
      throw new NotFoundException(`Site with ID ${id} not found`);
    }

    const shiftsMap = await this.loadShiftsMap([row.id]);
    return this.mapRow(row, shiftsMap.get(row.id) || []);
  }

  async getDetail(id: string): Promise<SiteDetailResponse> {
    const site = await this.findById(id);
    const [checkpoints, personnel] = await Promise.all([
      this.db
        .query<any>(
          `SELECT
            id,
            site_id AS "siteId",
            name,
            category,
            location_detail AS "locationDetail",
            task_description AS "taskDescription",
            COALESCE(asset_type, 'General Asset') AS "assetType",
            qr_code_token AS "qrCodeToken",
            is_active AS "isActive"
          FROM checkpoints
          WHERE site_id = $1 AND is_active = true
          ORDER BY name ASC`,
          [id],
        )
        .then((r) => r || []),
      this.db
        .query<any>(
          `SELECT
            u.id,
            u.full_name AS "fullName",
            u.username,
            u.role,
            u.division,
            u.security_rank AS "securityRank",
            u.is_active AS "isActive"
          FROM users u
          JOIN user_site_assignments usa ON usa.user_id = u.id
          WHERE usa.site_id = $1
          ORDER BY u.full_name ASC`,
          [id],
        )
        .then((r) => r || []),
    ]);

    return { site, checkpoints, personnel };
  }

  async create(data: Partial<Site>): Promise<Site> {
    const name = data.name?.trim();
    if (!name) {
      throw new BadRequestException('Nama Area / Site wajib diisi');
    }
    const { lat, lon } = this.validateCoordinates(data.latitude ?? -6.2088, data.longitude ?? 106.8456);
    const radius = this.validateGeofenceRadius(data.geofenceRadiusMeters, 100);
    const validatedPicPhone = this.validatePicPhone(data.picPhone);
    const code = this.generateSiteCode(name, data.code);
    const normalizedShifts = this.normalizeShiftsInput(data.shifts);
    const legacy = this.pickLegacyShiftTimes(normalizedShifts, data);

    try {
      const row = await this.db.queryOne<any>(
        `
        INSERT INTO sites (
          code, name, description, address, city, facility_type,
          pic_name, pic_phone, operational_hours,
          coordinates, geofence_radius_meters, is_active,
          shift_pagi_in, shift_pagi_out,
          shift_siang_in, shift_siang_out,
          shift_malam_in, shift_malam_out,
          shift_staff_in, shift_staff_out,
          shift_chief_in, shift_chief_out
        )
        VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9,
          ST_SetSRID(ST_MakePoint(($11)::double precision, ($10)::double precision), 4326),
          $12, $13,
          $14::time, $15::time,
          $16::time, $17::time,
          $18::time, $19::time,
          $20::time, $21::time,
          $22::time, $23::time
        )
        RETURNING ${SITE_SELECT_COLUMNS}
      `,
        [
          code,
          name,
          data.description?.trim() || null,
          data.address?.trim() || 'Indonesia',
          data.city?.trim() || 'Indonesia',
          data.facilityType?.trim() || 'Kantor',
          data.picName?.trim() || null,
          validatedPicPhone,
          data.operationalHours?.trim() || null,
          lat,
          lon,
          radius,
          data.isActive ?? true,
          legacy.pagiIn,
          legacy.pagiOut,
          legacy.siangIn,
          legacy.siangOut,
          legacy.malamIn,
          legacy.malamOut,
          legacy.staffIn,
          legacy.staffOut,
          legacy.chiefIn,
          legacy.chiefOut,
        ],
      );

      const savedShifts = await this.saveSiteShifts(row.id, normalizedShifts);
      return this.mapRow(row, savedShifts);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException('Kode Area sudah digunakan oleh site lain.');
      }
      throw err;
    }
  }

  async update(id: string, data: Partial<Site>): Promise<Site> {
    const existing = await this.findById(id);
    const name = data.name?.trim() || existing.name;
    const { lat, lon } = this.validateCoordinates(
      data.latitude ?? existing.latitude,
      data.longitude ?? existing.longitude,
    );
    const radius = this.validateGeofenceRadius(
      data.geofenceRadiusMeters,
      existing.geofenceRadiusMeters || 100,
    );
    const validatedPicPhone =
      data.picPhone !== undefined
        ? this.validatePicPhone(data.picPhone)
        : existing.picPhone ?? null;
    const code = data.code?.trim() ? data.code.trim().toUpperCase().slice(0, 20) : existing.code;

    const hasShiftUpdate = data.shifts !== undefined;
    const normalizedShifts = hasShiftUpdate
      ? this.normalizeShiftsInput(data.shifts)
      : existing.shifts || [];
    const legacy = this.pickLegacyShiftTimes(normalizedShifts, data, existing);

    try {
      const row = await this.db.queryOne<any>(
        `
        UPDATE sites
        SET
          code = $2,
          name = $3,
          description = $4,
          address = $5,
          city = $6,
          facility_type = $7,
          pic_name = $8,
          pic_phone = $9,
          operational_hours = $10,
          coordinates = ST_SetSRID(ST_MakePoint(($12)::double precision, ($11)::double precision), 4326),
          geofence_radius_meters = $13,
          is_active = $14,
          shift_pagi_in = $15::time,
          shift_pagi_out = $16::time,
          shift_siang_in = $17::time,
          shift_siang_out = $18::time,
          shift_malam_in = $19::time,
          shift_malam_out = $20::time,
          shift_staff_in = $21::time,
          shift_staff_out = $22::time,
          shift_chief_in = $23::time,
          shift_chief_out = $24::time,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING ${SITE_SELECT_COLUMNS}
      `,
        [
          id,
          code,
          name,
          data.description !== undefined ? data.description?.trim() || null : existing.description ?? null,
          data.address !== undefined ? data.address?.trim() || '' : existing.address,
          data.city !== undefined ? data.city?.trim() || 'Indonesia' : existing.city,
          data.facilityType !== undefined ? data.facilityType?.trim() || 'Kantor' : existing.facilityType ?? 'Kantor',
          data.picName !== undefined ? data.picName?.trim() || null : existing.picName ?? null,
          validatedPicPhone,
          data.operationalHours !== undefined
            ? data.operationalHours?.trim() || null
            : existing.operationalHours ?? null,
          lat,
          lon,
          radius,
          data.isActive ?? existing.isActive,
          legacy.pagiIn,
          legacy.pagiOut,
          legacy.siangIn,
          legacy.siangOut,
          legacy.malamIn,
          legacy.malamOut,
          legacy.staffIn,
          legacy.staffOut,
          legacy.chiefIn,
          legacy.chiefOut,
        ],
      );

      const finalShifts = hasShiftUpdate
        ? await this.saveSiteShifts(row.id, normalizedShifts)
        : existing.shifts || [];
      return this.mapRow(row, finalShifts);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException('Kode Area sudah digunakan oleh site lain.');
      }
      throw err;
    }
  }

  async remove(
    id: string,
    permanent = false,
  ): Promise<{ id: string; deleted: boolean; permanent?: boolean }> {
    const existing = await this.findById(id);

    if (permanent) {
      const usage = await this.db.queryOne<{
        attendance_count: string;
        patrol_count: string;
        sos_count: string;
        cleaning_count: string;
        driver_count: string;
      }>(
        `SELECT
          (SELECT COUNT(*) FROM attendances WHERE site_id = $1) AS attendance_count,
          (SELECT COUNT(*) FROM patrol_logs WHERE site_id = $1) AS patrol_count,
          (SELECT COUNT(*) FROM emergency_alerts WHERE site_id = $1) AS sos_count,
          (SELECT COUNT(*) FROM cleaning_checklists WHERE site_id = $1) AS cleaning_count,
          (SELECT COUNT(*) FROM driver_trip_logs WHERE site_id = $1) AS driver_count`,
        [existing.id],
      );

      const totalUsage =
        parseInt(usage?.attendance_count || '0', 10) +
        parseInt(usage?.patrol_count || '0', 10) +
        parseInt(usage?.sos_count || '0', 10) +
        parseInt(usage?.cleaning_count || '0', 10) +
        parseInt(usage?.driver_count || '0', 10);

      if (totalUsage > 0) {
        throw new BadRequestException(
          'Area tidak dapat dihapus permanen karena sudah memiliki riwayat absensi, patroli, sanitasi, logistik, atau SOS. Gunakan opsi Nonaktifkan agar rekam jejak tetap terjaga.',
        );
      }

      await this.db.query(`DELETE FROM site_shifts WHERE site_id = $1`, [existing.id]);
      await this.db.query(`DELETE FROM checkpoints WHERE site_id = $1`, [existing.id]);
      await this.db.query(`DELETE FROM user_site_assignments WHERE site_id = $1`, [existing.id]);
      await this.db.query(`DELETE FROM sites WHERE id = $1`, [existing.id]);
      return { id: existing.id, deleted: true, permanent: true };
    }

    await this.db.query(
      `UPDATE sites SET is_active = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [existing.id],
    );
    return { id: existing.id, deleted: true };
  }

  async verifyGeofence(siteId: string, lat: number, lon: number) {
    const coords = this.validateCoordinates(lat, lon);
    return this.db.checkSiteGeofence(siteId, coords.lat, coords.lon);
  }
}
