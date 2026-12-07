import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import {
  CheckpointMasterItem,
  parseCheckpointQrPayload,
} from '@patrol/types';

export type CheckpointItem = CheckpointMasterItem;

const CHECKPOINT_SELECT_SQL = `
  SELECT
    c.id,
    c.site_id AS "siteId",
    s.name AS "siteName",
    c.qr_code_token AS "qrCodeToken",
    c.category,
    c.name,
    c.location_detail AS "locationDetail",
    c.task_description AS "taskDescription",
    COALESCE(c.asset_type, 'General Asset') AS "assetType",
    ST_Y(s.coordinates::geometry) AS latitude,
    ST_X(s.coordinates::geometry) AS longitude,
    s.geofence_radius_meters AS "allowedDistanceMeters",
    c.is_active AS "isActive",
    c.created_at AS "createdAt",
    c.updated_at AS "updatedAt"
  FROM checkpoints c
  JOIN sites s ON c.site_id = s.id
`;

@Injectable()
export class CheckpointsService {
  constructor(private db: DatabaseService) {}

  private mapRow(r: any): CheckpointItem {
    return {
      ...r,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      allowedDistanceMeters: Number(r.allowedDistanceMeters),
    };
  }

  private async ensureActiveSite(
    siteId: string,
  ): Promise<{ id: string; code?: string | null }> {
    const site = await this.db.queryOne<{ id: string; code?: string | null }>(
      `SELECT id, code FROM sites WHERE id = $1 AND is_active = true`,
      [siteId],
    );
    if (!site) {
      throw new BadRequestException(
        'Area / Site tidak ditemukan atau sedang nonaktif.',
      );
    }
    return site;
  }

  private generateToken(siteCode?: string | null): string {
    const prefix =
      (siteCode || 'SITE')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase()
        .slice(0, 6) || 'SITE';
    const timePart = Date.now().toString(36).toUpperCase().slice(-4);
    const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `QR-${prefix}-${timePart}${randPart}`;
  }

  async findAll(
    filtersOrCategory?:
      | string
      | { category?: string; siteId?: string; search?: string },
  ): Promise<CheckpointItem[]> {
    const filters =
      typeof filtersOrCategory === 'string'
        ? { category: filtersOrCategory }
        : filtersOrCategory || {};

    let query = `${CHECKPOINT_SELECT_SQL} WHERE c.is_active = true`;
    const params: any[] = [];
    let paramIndex = 1;

    if (filters.siteId && filters.siteId.trim()) {
      query += ` AND c.site_id = $${paramIndex++}`;
      params.push(filters.siteId.trim());
    }

    if (filters.category && filters.category.trim()) {
      query += ` AND c.category = $${paramIndex++}`;
      params.push(filters.category.trim());
    }

    if (filters.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      query += ` AND (
        c.name ILIKE $${paramIndex}
        OR COALESCE(c.location_detail, '') ILIKE $${paramIndex}
        OR COALESCE(c.task_description, '') ILIKE $${paramIndex}
        OR c.qr_code_token ILIKE $${paramIndex}
        OR s.name ILIKE $${paramIndex}
      )`;
      params.push(term);
      paramIndex++;
    }

    query += ` ORDER BY s.name ASC, c.name ASC`;

    const rows = await this.db.query<any>(query, params);
    return rows.map((r) => this.mapRow(r));
  }

  async findBySite(siteId: string, category?: string): Promise<CheckpointItem[]> {
    let query = `${CHECKPOINT_SELECT_SQL} WHERE c.site_id = $1 AND c.is_active = true`;
    const params: any[] = [siteId];

    if (category && category.trim()) {
      query += ` AND c.category ILIKE $2`;
      params.push(`%${category.trim()}%`);
    }

    query += ` ORDER BY c.name ASC`;

    const rows = await this.db.query<any>(query, params);
    return rows.map((r) => this.mapRow(r));
  }

  async findById(id: string): Promise<CheckpointItem> {
    const row = await this.db.queryOne<any>(
      `${CHECKPOINT_SELECT_SQL} WHERE c.id = $1`,
      [id],
    );

    if (!row) {
      throw new NotFoundException(`Checkpoint with ID ${id} not found`);
    }

    return this.mapRow(row);
  }

  async findByQrToken(qrToken: string): Promise<CheckpointItem> {
    const parsedToken = parseCheckpointQrPayload(qrToken);
    const row = await this.db.queryOne<any>(
      `${CHECKPOINT_SELECT_SQL}
       WHERE (c.qr_code_token = $1 OR c.qr_code_token ILIKE $1 OR c.id::text = $1)
         AND c.is_active = true`,
      [parsedToken || qrToken],
    );

    if (!row) {
      throw new NotFoundException(`Checkpoint with QR Code "${qrToken}" not found`);
    }

    return this.mapRow(row);
  }

  async create(data: {
    siteId: string;
    qrCodeToken?: string;
    category?: string;
    name: string;
    locationDetail?: string;
    taskDescription?: string;
    assetType?: string;
    isActive?: boolean;
  }): Promise<CheckpointItem> {
    const site = await this.ensureActiveSite(data.siteId);
    const qrToken = data.qrCodeToken?.trim() || this.generateToken(site.code);
    const cleanName = data.name.trim();
    if (!cleanName) {
      throw new BadRequestException('Nama checkpoint wajib diisi.');
    }

    try {
      const row = await this.db.queryOne<any>(
        `
        INSERT INTO checkpoints (
          site_id, qr_code_token, category, name, location_detail, task_description, asset_type, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `,
        [
          data.siteId,
          qrToken,
          data.category || 'Security',
          cleanName,
          data.locationDetail?.trim() || null,
          data.taskDescription?.trim() || null,
          data.assetType?.trim() || 'General Asset',
          data.isActive ?? true,
        ],
      );

      return this.findById(row.id);
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException(
          `Kode QR "${qrToken}" sudah digunakan oleh checkpoint lain.`,
        );
      }
      throw err;
    }
  }

  async update(
    id: string,
    data: {
      siteId?: string;
      category?: string;
      name?: string;
      locationDetail?: string;
      taskDescription?: string;
      assetType?: string;
      isActive?: boolean;
    },
  ): Promise<CheckpointItem> {
    await this.findById(id);

    if (data.siteId !== undefined) {
      await this.ensureActiveSite(data.siteId);
    }

    const cleanName = data.name !== undefined ? data.name.trim() : null;
    if (cleanName !== null && !cleanName) {
      throw new BadRequestException('Nama checkpoint tidak boleh kosong.');
    }

    await this.db.query(
      `
      UPDATE checkpoints
      SET
        site_id = COALESCE($2, site_id),
        category = COALESCE($3, category),
        name = COALESCE($4, name),
        location_detail = COALESCE($5, location_detail),
        task_description = COALESCE($6, task_description),
        asset_type = COALESCE($7, asset_type),
        is_active = COALESCE($8, is_active),
        updated_at = NOW()
      WHERE id = $1
      `,
      [
        id,
        data.siteId ?? null,
        data.category ?? null,
        cleanName,
        data.locationDetail !== undefined ? data.locationDetail.trim() : null,
        data.taskDescription !== undefined ? data.taskDescription.trim() : null,
        data.assetType !== undefined ? data.assetType.trim() : null,
        data.isActive ?? null,
      ],
    );
    return this.findById(id);
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const existing = await this.findById(id);
    if (existing.isActive !== false) {
      await this.db.query(
        `UPDATE checkpoints SET is_active = false, updated_at = NOW() WHERE id = $1`,
        [id],
      );
    }
    return { deleted: true, id };
  }

  async bulkImport(items: any[]): Promise<{ importedCount: number; errors: string[] }> {
    let importedCount = 0;
    const errors: string[] = [];

    const sites = await this.db.query<any>(`SELECT id, name FROM sites WHERE is_active = true`);
    const siteMap = new Map<string, string>();
    for (const s of sites) {
      siteMap.set(s.name.trim().toLowerCase(), s.id);
      siteMap.set(s.id, s.id);
    }

    const defaultSiteId = sites.length > 0 ? sites[0].id : null;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        const siteId =
          (item.siteCodeOrName && siteMap.get(item.siteCodeOrName.trim().toLowerCase())) ||
          (item.siteId && siteMap.get(item.siteId)) ||
          defaultSiteId;

        if (!siteId) {
          errors.push(`Row ${i + 1}: Site "${item.siteCodeOrName || item.siteId}" not found`);
          continue;
        }

        const qrToken =
          item.qrPayload ||
          item.qrCodeToken ||
          `CP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

        await this.db.query(
          `INSERT INTO checkpoints (site_id, qr_code_token, category, name, location_detail, task_description, asset_type, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, true)
           ON CONFLICT (qr_code_token) DO UPDATE
           SET name = EXCLUDED.name, location_detail = EXCLUDED.location_detail, task_description = EXCLUDED.task_description, asset_type = EXCLUDED.asset_type`,
          [
            siteId,
            qrToken,
            item.kategori || item.category || 'Security',
            item.namaAset || item.name,
            item.lokasi || item.locationDetail || '',
            item.deskripsiTugas || item.taskDescription || '',
            item.jenisAset || item.assetType || 'General Asset',
          ],
        );
        importedCount++;
      } catch (err: any) {
        errors.push(`Row ${i + 1}: ${err.message}`);
      }
    }

    return { importedCount, errors };
  }

  getImportTemplate(): string {
    return (
      'namaAset,kategori,lokasi,deskripsiTugas,jenisAset,siteCodeOrName\n' +
      'Pos Gerbang Utama,Security,Gerbang Depan,Pemeriksaan Akses Masuk Tamu,Pos Jaga,Site Proyek Demo\n' +
      'Toilet Lantai 1,Cleaning Service,Lobby Utama,Pembersihan Sanitasi Berkala,Sanitasi,Site Proyek Demo'
    );
  }
}
