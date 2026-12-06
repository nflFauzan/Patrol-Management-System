import { BadRequestException, ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { Site } from '@patrol/types';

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

@Injectable()
export class SitesService implements OnModuleInit {
  constructor(private db: DatabaseService) {}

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
      `);
    } catch {
      // Ignore if DB lacks DDL permission or is offline during unit tests
    }
  }

  private mapRow(row: any): Site {
    return {
      ...row,
      code: row.code || String(row.id).substring(0, 8).toUpperCase(),
      city: row.city || 'Indonesia',
      facilityType: row.facilityType || 'Kantor',
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      geofenceRadiusMeters: Number(row.geofenceRadiusMeters ?? 100),
    };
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

  private generateSiteCode(name: string, provided?: string | null): string {
    if (provided && provided.trim()) {
      return provided.trim().toUpperCase().slice(0, 20);
    }
    const prefix = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 7) || 'SITE';
    const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${suffix}`.slice(0, 20);
  }

  async findAll(includeInactive = false): Promise<Site[]> {
    const whereClause = includeInactive ? '' : 'WHERE is_active = true';
    const rows = await this.db.query<any>(`
      SELECT ${SITE_SELECT_COLUMNS}
      FROM sites
      ${whereClause}
      ORDER BY name ASC
    `);

    return rows.map((r) => this.mapRow(r));
  }

  async findById(id: string): Promise<Site> {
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

    return this.mapRow(row);
  }

  async create(data: Partial<Site>): Promise<Site> {
    const name = data.name?.trim();
    if (!name) {
      throw new BadRequestException('Nama Area / Site wajib diisi');
    }
    const { lat, lon } = this.validateCoordinates(data.latitude ?? -6.2088, data.longitude ?? 106.8456);
    const radius = Math.min(5000, Math.max(20, Number(data.geofenceRadiusMeters) || 100));
    const code = this.generateSiteCode(name, data.code);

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
          data.picPhone?.trim() || null,
          data.operationalHours?.trim() || null,
          lat,
          lon,
          radius,
          data.isActive ?? true,
          this.sanitizeTime(data.shiftPagiIn || data.shiftPagiMasuk, '07:00:00'),
          this.sanitizeTime(data.shiftPagiOut || data.shiftPagiPulang, '15:00:00'),
          this.sanitizeTime(data.shiftSiangIn || data.shiftSiangMasuk, '15:00:00'),
          this.sanitizeTime(data.shiftSiangOut || data.shiftSiangPulang, '23:00:00'),
          this.sanitizeTime(data.shiftMalamIn || data.shiftMalamMasuk, '23:00:00'),
          this.sanitizeTime(data.shiftMalamOut || data.shiftMalamPulang, '07:00:00'),
          this.sanitizeTime(data.shiftStaffIn || data.shiftStafMasuk, '08:00:00'),
          this.sanitizeTime(data.shiftStaffOut || data.shiftStafPulang, '17:00:00'),
          this.sanitizeTime(data.shiftChiefIn || data.shiftChiefMasuk, '08:00:00'),
          this.sanitizeTime(data.shiftChiefOut || data.shiftChiefPulang, '17:00:00'),
        ],
      );

      return this.mapRow(row);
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
    const radius = Math.min(
      5000,
      Math.max(20, Number(data.geofenceRadiusMeters ?? existing.geofenceRadiusMeters) || 100),
    );
    const code = data.code?.trim() ? data.code.trim().toUpperCase().slice(0, 20) : existing.code;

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
          data.picPhone !== undefined ? data.picPhone?.trim() || null : existing.picPhone ?? null,
          data.operationalHours !== undefined
            ? data.operationalHours?.trim() || null
            : existing.operationalHours ?? null,
          lat,
          lon,
          radius,
          data.isActive ?? existing.isActive,
          this.sanitizeTime(data.shiftPagiIn || data.shiftPagiMasuk, existing.shiftPagiIn || '07:00:00'),
          this.sanitizeTime(data.shiftPagiOut || data.shiftPagiPulang, existing.shiftPagiOut || '15:00:00'),
          this.sanitizeTime(data.shiftSiangIn || data.shiftSiangMasuk, existing.shiftSiangIn || '15:00:00'),
          this.sanitizeTime(data.shiftSiangOut || data.shiftSiangPulang, existing.shiftSiangOut || '23:00:00'),
          this.sanitizeTime(data.shiftMalamIn || data.shiftMalamMasuk, existing.shiftMalamIn || '23:00:00'),
          this.sanitizeTime(data.shiftMalamOut || data.shiftMalamPulang, existing.shiftMalamOut || '07:00:00'),
          this.sanitizeTime(data.shiftStaffIn || data.shiftStafMasuk, existing.shiftStaffIn || '08:00:00'),
          this.sanitizeTime(data.shiftStaffOut || data.shiftStafPulang, existing.shiftStaffOut || '17:00:00'),
          this.sanitizeTime(data.shiftChiefIn || data.shiftChiefMasuk, existing.shiftChiefIn || '08:00:00'),
          this.sanitizeTime(data.shiftChiefOut || data.shiftChiefPulang, existing.shiftChiefOut || '17:00:00'),
        ],
      );

      return this.mapRow(row);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException('Kode Area sudah digunakan oleh site lain.');
      }
      throw err;
    }
  }

  async remove(id: string): Promise<{ id: string; deleted: boolean }> {
    const existing = await this.findById(id);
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
