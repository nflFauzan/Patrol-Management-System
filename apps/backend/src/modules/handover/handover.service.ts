import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '@patrol/types';

export interface CreateHandoverDto {
  siteId: string;
  division?: string;
  shiftName: string;
  personnelOnDutyCount?: number;
  weaponsInventoryNotes?: string;
  generalNotes?: string;
  checklist?: Array<{ label: string; ok: boolean; notes?: string }>;
  openIssues?: Array<{ title: string; priority?: string; resolved?: boolean }>;
}

@Injectable()
export class HandoverService {
  constructor(
    private readonly db: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async createHandover(userId: string, dto: CreateHandoverDto) {
    if (!dto.siteId || !dto.shiftName) {
      throw new BadRequestException('siteId dan shiftName wajib diisi');
    }

    const row = await this.db.queryOne<any>(
      `INSERT INTO shift_handovers (
         site_id, danru_id, shift_name, handover_time,
         personnel_on_duty_count, weapons_inventory_notes, general_notes,
         division, checklist_json, open_issues_json, status
       )
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP, $4, $5, $6, $7, $8, $9, 'PENDING_ACCEPTANCE')
       RETURNING
         id, site_id AS "siteId", danru_id AS "outgoingUserId",
         shift_name AS "shiftName", division, handover_time AS "handoverTime",
         checklist_json AS "checklist", open_issues_json AS "openIssues", status`,
      [
        dto.siteId,
        userId,
        dto.shiftName,
        dto.personnelOnDutyCount ?? 1,
        dto.weaponsInventoryNotes || null,
        dto.generalNotes || null,
        (dto.division || 'SECURITY').toUpperCase(),
        JSON.stringify(dto.checklist || []),
        JSON.stringify(dto.openIssues || []),
      ],
    );

    await this.auditService.recordImmutableLog({
      actorId: userId,
      action: 'HANDOVER_CREATED',
      entity: 'shift_handovers',
      entityId: row?.id,
      after: { siteId: dto.siteId, shiftName: dto.shiftName, division: dto.division },
    });

    return row;
  }

  async acceptHandover(handoverId: string, incomingUserId: string, role?: string) {
    const existing = await this.db.queryOne<any>(
      `SELECT * FROM shift_handovers WHERE id = $1`,
      [handoverId],
    );
    if (!existing) {
      throw new NotFoundException('Catatan serah terima tidak ditemukan');
    }
    if (existing.danru_id === incomingUserId && role !== UserRole.ADMIN_SUPER) {
      throw new ForbiddenException('Petugas yang menyerahkan shift tidak boleh menerima serah terima miliknya sendiri.');
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE shift_handovers
       SET accepted_by = $2, accepted_at = CURRENT_TIMESTAMP, status = 'ACCEPTED'
       WHERE id = $1
       RETURNING id, status, accepted_by AS "acceptedBy", accepted_at AS "acceptedAt"`,
      [handoverId, incomingUserId],
    );

    await this.auditService.recordImmutableLog({
      actorId: incomingUserId,
      action: 'HANDOVER_ACCEPTED',
      entity: 'shift_handovers',
      entityId: handoverId,
      before: { status: existing.status },
      after: { status: 'ACCEPTED', acceptedBy: incomingUserId },
    });

    return updated;
  }

  async reviewHandover(handoverId: string, supervisorId: string) {
    const existing = await this.db.queryOne<any>(
      `SELECT * FROM shift_handovers WHERE id = $1`,
      [handoverId],
    );
    if (!existing) {
      throw new NotFoundException('Catatan serah terima tidak ditemukan');
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE shift_handovers
       SET reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP, status = 'REVIEWED'
       WHERE id = $1
       RETURNING id, status, reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt"`,
      [handoverId, supervisorId],
    );

    await this.auditService.recordImmutableLog({
      actorId: supervisorId,
      action: 'HANDOVER_REVIEWED',
      entity: 'shift_handovers',
      entityId: handoverId,
      before: { status: existing.status },
      after: { status: 'REVIEWED', reviewedBy: supervisorId },
    });

    return updated;
  }

  async getHandovers(siteId?: string, division?: string, limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let idx = 1;

    if (siteId) {
      conditions.push(`sh.site_id = $${idx++}`);
      params.push(siteId);
    }
    if (division) {
      conditions.push(`UPPER(sh.division) = UPPER($${idx++})`);
      params.push(division);
    }

    return this.db.query(
      `SELECT
         sh.id, sh.site_id AS "siteId", s.name AS "siteName",
         sh.danru_id AS "outgoingUserId", u_out.full_name AS "outgoingName",
         sh.accepted_by AS "acceptedBy", u_in.full_name AS "incomingName",
         sh.division, sh.shift_name AS "shiftName",
         sh.handover_time AS "handoverTime",
         sh.checklist_json AS "checklist", sh.open_issues_json AS "openIssues",
         sh.general_notes AS "generalNotes", sh.status
       FROM shift_handovers sh
       LEFT JOIN sites s ON s.id = sh.site_id
       LEFT JOIN users u_out ON u_out.id = sh.danru_id
       LEFT JOIN users u_in ON u_in.id = sh.accepted_by
       WHERE ${conditions.join(' AND ')}
       ORDER BY sh.handover_time DESC
       LIMIT ${safeLimit}`,
      params,
    );
  }

  async getOpenIssues(siteId: string) {
    return this.db.query(
      `SELECT
         sh.id, sh.division, sh.shift_name AS "shiftName",
         sh.handover_time AS "handoverTime",
         sh.open_issues_json AS "openIssues",
         u_out.full_name AS "outgoingName"
       FROM shift_handovers sh
       LEFT JOIN users u_out ON u_out.id = sh.danru_id
       WHERE sh.site_id = $1
         AND jsonb_array_length(COALESCE(sh.open_issues_json, '[]'::jsonb)) > 0
       ORDER BY sh.handover_time DESC
       LIMIT 10`,
      [siteId],
    );
  }
}
