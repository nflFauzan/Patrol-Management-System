import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  Optional,
  Logger,
} from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import {
  User,
  UserRole,
  Division,
  SecurityRank,
  ApproveUserDto,
  RejectUserDto,
  RoleDefinition,
  PermissionDefinition,
} from '@patrol/types';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { VerifyDeleteDto } from './dto/verify-delete.dto';
import { saveBase64Image, normalizePhotoUrl } from '../../common/utils/file-upload.util';
import * as bcrypt from 'bcryptjs';

export interface UserActorContext {
  id?: string | null;
  ip?: string | null;
}

const USER_BASE_SELECT = `
  u.id, u.nik, u.username, u.email, u.full_name, u.phone_number, u.role, u.division,
  u.security_rank, u.working_hours_per_day, u.gaji_pokok, u.tunjangan,
  u.lembur_per_jam, u.potongan_bpjs, u.potongan_alpa, u.potongan_lupa_absen,
  u.photo_key, u.is_active, u.is_approved, u.approved_by, u.approved_at,
  u.rejection_reason, u.privacy_consent_at, u.privacy_policy_version,
  u.last_login_at, u.created_at, u.updated_at
`;

const USER_RETURNING_COLUMNS = `
  id, nik, username, email, full_name, phone_number, role, division,
  security_rank, working_hours_per_day, gaji_pokok, tunjangan,
  lembur_per_jam, potongan_bpjs, potongan_alpa, potongan_lupa_absen,
  photo_key, is_active, is_approved, approved_by, approved_at,
  rejection_reason, privacy_consent_at, privacy_policy_version,
  last_login_at, created_at, updated_at
`;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private db: DatabaseService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  private mapUser(row: any): User {
    const multiSiteIds: string[] = Array.isArray(row.multi_site_ids)
      ? row.multi_site_ids.filter(Boolean)
      : row.site_id
        ? [row.site_id]
        : [];
    const siteNames: string[] = Array.isArray(row.site_names)
      ? row.site_names.filter(Boolean)
      : row.site_name
        ? [row.site_name]
        : [];

    return {
      id: row.id,
      username: row.username,
      email: row.email || '',
      fullName: row.full_name || row.fullName || '',
      phone: row.phone_number || row.phone || '',
      role: row.role as UserRole,
      division: row.division as Division,
      securityRank: (row.security_rank || row.securityRank || null) as SecurityRank | null,
      siteId: row.site_id || row.siteId || multiSiteIds[0] || null,
      siteName: row.site_name || row.siteName || siteNames[0] || undefined,
      multiSiteIds,
      siteNames,
      workingHoursPerDay: Number(row.working_hours_per_day || 8),
      gajiPokok: Number(row.gaji_pokok || 0),
      tunjangan: Number(row.tunjangan || 0),
      lemburPerJam: Number(row.lembur_per_jam || 0),
      potonganBpjs: Number(row.potongan_bpjs || 0),
      potonganAlpa: Number(row.potongan_alpa || 0),
      potonganLupaAbsen: Number(row.potongan_lupa_absen || 0),
      isActive: row.is_active !== undefined ? row.is_active : row.isActive !== undefined ? row.isActive : true,
      isApproved: row.is_approved !== undefined ? row.is_approved : row.isApproved !== undefined ? row.isApproved : false,
      approvedBy: row.approved_by || row.approvedBy || null,
      approvedAt: row.approved_at || row.approvedAt || null,
      rejectionReason: row.rejection_reason || row.rejectionReason || null,
      privacyConsentAt: row.privacy_consent_at || row.privacyConsentAt || null,
      privacyPolicyVersion: row.privacy_policy_version || row.privacyPolicyVersion || null,
      avatarUrl: normalizePhotoUrl(row.photo_key || row.avatarUrl || null),
      lastLoginAt: row.last_login_at || null,
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  private buildAuditSnapshot(user: Record<string, any> | null): Record<string, any> | null {
    if (!user) return null;
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName ?? user.full_name,
      email: user.email ?? null,
      phone: user.phone ?? user.phone_number ?? null,
      role: user.role,
      division: user.division,
      securityRank: user.securityRank ?? user.security_rank ?? null,
      siteId: user.siteId ?? user.site_id ?? null,
      multiSiteIds: user.multiSiteIds ?? user.multi_site_ids ?? [],
      workingHoursPerDay: user.workingHoursPerDay ?? user.working_hours_per_day,
      gajiPokok: user.gajiPokok ?? user.gaji_pokok,
      tunjangan: user.tunjangan,
      lemburPerJam: user.lemburPerJam ?? user.lembur_per_jam,
      potonganBpjs: user.potonganBpjs ?? user.potongan_bpjs,
      potonganAlpa: user.potonganAlpa ?? user.potongan_alpa,
      potonganLupaAbsen: user.potonganLupaAbsen ?? user.potongan_lupa_absen,
      isActive: user.isActive ?? user.is_active,
      isApproved: user.isApproved ?? user.is_approved,
    };
  }

  private isSuperAdminRole(role?: string | null): boolean {
    return role === UserRole.ADMIN_SUPER || role === 'SUPER_ADMIN';
  }

  private async resolveAndValidateSites(
    role: string,
    siteId?: string | null,
    multiSiteIds?: string[],
    requireForNonSuperAdmin = true,
  ): Promise<string[]> {
    const rawIds: string[] = [];
    if (Array.isArray(multiSiteIds)) {
      for (const sId of multiSiteIds) {
        if (typeof sId === 'string' && sId.trim() && !rawIds.includes(sId.trim())) {
          rawIds.push(sId.trim());
        }
      }
    }
    if (typeof siteId === 'string' && siteId.trim() && !rawIds.includes(siteId.trim())) {
      rawIds.unshift(siteId.trim());
    }

    if (requireForNonSuperAdmin && !this.isSuperAdminRole(role) && rawIds.length === 0) {
      throw new BadRequestException(
        'Penempatan Area (minimal 1 site) wajib dipilih untuk peran non-Super Admin.',
      );
    }

    if (rawIds.length > 0) {
      const foundRows = await this.db.query<{ id: string }>(
        `SELECT id::text AS id FROM sites WHERE id::text = ANY($1::text[])`,
        [rawIds],
      );
      const foundSet = new Set((foundRows || []).map((r) => r.id));
      const missing = rawIds.filter((id) => !foundSet.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(`Area penempatan tidak ditemukan: ${missing.join(', ')}`);
      }
    }

    return rawIds;
  }

  private async syncSiteAssignments(userId: string, siteIds: string[]): Promise<void> {
    await this.db.query(`DELETE FROM user_site_assignments WHERE user_id = $1`, [userId]);
    for (const sId of siteIds) {
      await this.db.query(
        `INSERT INTO user_site_assignments (user_id, site_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, sId],
      );
    }
  }

  private async syncUserRoleRow(userId: string, roleCode: string): Promise<void> {
    const roleRow = await this.db.queryOne<{ id: string; code: string }>(
      `SELECT id, code FROM roles WHERE code = $1 LIMIT 1`,
      [roleCode],
    );
    if (!roleRow) return;
    await this.db.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await this.db.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, roleRow.id],
    );
  }

  private async ensureNotLastActiveSuperAdmin(
    currentRole: string,
    nextRole?: string,
    nextIsActive?: boolean,
  ): Promise<void> {
    if (!this.isSuperAdminRole(currentRole)) return;
    const isDemoting = Boolean(nextRole && !this.isSuperAdminRole(nextRole));
    const isDeactivating = nextIsActive === false;
    if (!isDemoting && !isDeactivating) return;

    const activeSuperAdminCount = await this.db.queryOne<{ count: string }>(
      `SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN_SUPER' AND is_active = true`,
    );
    if (parseInt(activeSuperAdminCount?.count || '0', 10) <= 1) {
      throw new BadRequestException(
        'Tidak dapat menonaktifkan atau mencabut hak akses Super Administrator terakhir yang aktif.',
      );
    }
  }

  async findAll(query?: { siteId?: string; division?: string; search?: string }): Promise<User[]> {
    let sql = `
      SELECT 
        ${USER_BASE_SELECT},
        (ARRAY_AGG(usa.site_id ORDER BY usa.site_id) FILTER (WHERE usa.site_id IS NOT NULL))[1] AS site_id,
        (ARRAY_AGG(s.name ORDER BY usa.site_id) FILTER (WHERE s.name IS NOT NULL))[1] AS site_name,
        ARRAY_AGG(DISTINCT usa.site_id) FILTER (WHERE usa.site_id IS NOT NULL) AS multi_site_ids,
        ARRAY_AGG(s.name ORDER BY usa.site_id) FILTER (WHERE s.name IS NOT NULL) AS site_names
      FROM users u
      LEFT JOIN user_site_assignments usa ON u.id = usa.user_id
      LEFT JOIN sites s ON s.id = usa.site_id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramIndex = 1;

    if (query?.siteId && query.siteId !== '__SEMUA__') {
      sql += ` AND EXISTS (SELECT 1 FROM user_site_assignments usa_f WHERE usa_f.user_id = u.id AND usa_f.site_id = $${paramIndex++})`;
      params.push(query.siteId);
    }

    if (query?.division && query.division !== '__SEMUA__') {
      sql += ` AND LOWER(u.division) = LOWER($${paramIndex++})`;
      params.push(query.division);
    }

    if (query?.search) {
      sql += ` AND (LOWER(u.full_name) LIKE $${paramIndex} OR LOWER(u.username) LIKE $${paramIndex} OR LOWER(COALESCE(u.nik, '')) LIKE $${paramIndex})`;
      params.push(`%${query.search.toLowerCase()}%`);
      paramIndex++;
    }

    sql += `
      GROUP BY u.id
      ORDER BY u.created_at DESC
    `;

    const rows = await this.db.query<any>(sql, params);
    return rows.map((r) => this.mapUser(r));
  }

  private static readonly UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  async findById(id: string): Promise<User> {
    if (!id || !UsersService.UUID_REGEX.test(id)) {
      throw new NotFoundException(`Karyawan dengan ID "${id}" tidak ditemukan.`);
    }
    const row = await this.db.queryOne<any>(
      `
      SELECT 
        ${USER_BASE_SELECT},
        (ARRAY_AGG(usa.site_id ORDER BY usa.site_id) FILTER (WHERE usa.site_id IS NOT NULL))[1] AS site_id,
        (ARRAY_AGG(s.name ORDER BY usa.site_id) FILTER (WHERE s.name IS NOT NULL))[1] AS site_name,
        ARRAY_AGG(DISTINCT usa.site_id) FILTER (WHERE usa.site_id IS NOT NULL) AS multi_site_ids,
        ARRAY_AGG(s.name ORDER BY usa.site_id) FILTER (WHERE s.name IS NOT NULL) AS site_names
      FROM users u
      LEFT JOIN user_site_assignments usa ON u.id = usa.user_id
      LEFT JOIN sites s ON s.id = usa.site_id
      WHERE u.id = $1
      GROUP BY u.id
    `,
      [id],
    );

    if (!row) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return this.mapUser(row);
  }

  async create(dto: CreateUserDto, actor?: UserActorContext): Promise<User> {
    const normalizedUsername = dto.username.trim().toLowerCase();

    // Check duplicate username
    const existing = await this.db.queryOne<any>(
      `SELECT id FROM users WHERE LOWER(username) = LOWER($1)`,
      [normalizedUsername],
    );

    if (existing) {
      throw new BadRequestException(`Username "${dto.username}" sudah digunakan.`);
    }

    const effectiveSiteIds = await this.resolveAndValidateSites(
      dto.role,
      dto.siteId,
      dto.multiSiteIds,
      true,
    );

    const effectiveSecurityRank =
      dto.division === Division.SECURITY ? dto.securityRank || SecurityRank.ANGGOTA : null;

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const photoKey = dto.avatarUrl
      ? saveBase64Image(dto.avatarUrl, 'avatar', normalizedUsername)
      : null;

    const row = await this.db.queryOne<any>(
      `
      INSERT INTO users (
        username, password_hash, full_name, email, phone_number, role, division,
        security_rank, working_hours_per_day, gaji_pokok, tunjangan,
        lembur_per_jam, potongan_bpjs, potongan_alpa, potongan_lupa_absen,
        photo_key, is_active, is_approved
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, true)
      RETURNING ${USER_RETURNING_COLUMNS}
    `,
      [
        normalizedUsername,
        hashedPassword,
        dto.fullName.trim(),
        dto.email?.trim() || null,
        dto.phone?.trim() || null,
        dto.role,
        dto.division,
        effectiveSecurityRank,
        dto.workingHoursPerDay ?? 8,
        dto.gajiPokok ?? 0,
        dto.tunjangan ?? 0,
        dto.lemburPerJam ?? 0,
        dto.potonganBpjs ?? 0,
        dto.potonganAlpa ?? 0,
        dto.potonganLupaAbsen ?? 0,
        photoKey,
        dto.isActive ?? true,
      ],
    );

    if (effectiveSiteIds.length > 0) {
      await this.syncSiteAssignments(row.id, effectiveSiteIds);
    }

    await this.syncUserRoleRow(row.id, dto.role);

    const mapped = this.mapUser({
      ...row,
      site_id: effectiveSiteIds[0] || null,
      multi_site_ids: effectiveSiteIds,
    });

    await this.audit?.recordImmutableLog({
      actorId: actor?.id || null,
      action: 'USER_CREATED',
      entity: 'users',
      entityId: mapped.id,
      before: null,
      after: this.buildAuditSnapshot(mapped),
      ipAddress: actor?.ip || null,
    });

    return mapped;
  }

  async update(id: string, dto: UpdateUserDto, actor?: UserActorContext): Promise<User> {
    const existing = await this.db.queryOne<any>(
      `SELECT ${USER_RETURNING_COLUMNS} FROM users WHERE id = $1`,
      [id],
    );
    if (!existing) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const nextRole = dto.role ?? existing.role;
    const nextDivision = dto.division ?? existing.division;

    await this.ensureNotLastActiveSuperAdmin(existing.role, dto.role, dto.isActive);

    const hasSiteMutation = dto.siteId !== undefined || dto.multiSiteIds !== undefined;
    let effectiveSiteIds: string[] | undefined;
    if (hasSiteMutation) {
      effectiveSiteIds = await this.resolveAndValidateSites(
        nextRole,
        dto.siteId,
        dto.multiSiteIds,
        true,
      );
    }

    const updates: string[] = [];
    const params: any[] = [];
    let pIdx = 1;

    if (dto.fullName !== undefined) {
      updates.push(`full_name = $${pIdx++}`);
      params.push(dto.fullName.trim());
    }
    if (dto.email !== undefined) {
      updates.push(`email = $${pIdx++}`);
      params.push(dto.email?.trim() || null);
    }
    if (dto.phone !== undefined) {
      updates.push(`phone_number = $${pIdx++}`);
      params.push(dto.phone?.trim() || null);
    }
    if (dto.role !== undefined) {
      updates.push(`role = $${pIdx++}`);
      params.push(dto.role);
    }
    if (dto.division !== undefined) {
      updates.push(`division = $${pIdx++}`);
      params.push(dto.division);
    }

    if (nextDivision !== Division.SECURITY) {
      if (dto.division !== undefined || dto.securityRank !== undefined) {
        updates.push(`security_rank = $${pIdx++}`);
        params.push(null);
      }
    } else if (dto.securityRank !== undefined || (dto.division === Division.SECURITY && !existing.security_rank)) {
      updates.push(`security_rank = $${pIdx++}`);
      params.push(dto.securityRank ?? existing.security_rank ?? SecurityRank.ANGGOTA);
    }

    if (dto.workingHoursPerDay !== undefined) {
      updates.push(`working_hours_per_day = $${pIdx++}`);
      params.push(dto.workingHoursPerDay);
    }
    if (dto.gajiPokok !== undefined) {
      updates.push(`gaji_pokok = $${pIdx++}`);
      params.push(dto.gajiPokok);
    }
    if (dto.tunjangan !== undefined) {
      updates.push(`tunjangan = $${pIdx++}`);
      params.push(dto.tunjangan);
    }
    if (dto.lemburPerJam !== undefined) {
      updates.push(`lembur_per_jam = $${pIdx++}`);
      params.push(dto.lemburPerJam);
    }
    if (dto.potonganBpjs !== undefined) {
      updates.push(`potongan_bpjs = $${pIdx++}`);
      params.push(dto.potonganBpjs);
    }
    if (dto.potonganAlpa !== undefined) {
      updates.push(`potongan_alpa = $${pIdx++}`);
      params.push(dto.potonganAlpa);
    }
    if (dto.potonganLupaAbsen !== undefined) {
      updates.push(`potongan_lupa_absen = $${pIdx++}`);
      params.push(dto.potonganLupaAbsen);
    }
    if (dto.isActive !== undefined) {
      updates.push(`is_active = $${pIdx++}`);
      params.push(dto.isActive);
    }
    if (dto.avatarUrl !== undefined) {
      const savedPhoto = dto.avatarUrl ? saveBase64Image(dto.avatarUrl, 'avatar', id) : null;
      updates.push(`photo_key = $${pIdx++}`);
      params.push(savedPhoto);
    }
    if (dto.password) {
      const hashed = await bcrypt.hash(dto.password, 10);
      updates.push(`password_hash = $${pIdx++}`);
      params.push(hashed);
    }

    updates.push(`updated_at = CURRENT_TIMESTAMP`);

    params.push(id);
    const sql = `
      UPDATE users 
      SET ${updates.join(', ')}
      WHERE id = $${pIdx}
      RETURNING ${USER_RETURNING_COLUMNS}
    `;

    const row = await this.db.queryOne<any>(sql, params);

    if (hasSiteMutation && effectiveSiteIds) {
      await this.syncSiteAssignments(id, effectiveSiteIds);
    }

    if (dto.role !== undefined) {
      await this.syncUserRoleRow(id, dto.role);
    }

    // Reload user with site assignments joined so non-site updates (e.g., isActive toggle)
    // never wipe multiSiteIds/siteNames in API responses.
    let mapped: User;
    try {
      mapped = await this.findById(id);
    } catch {
      mapped = this.mapUser({
        ...row,
        ...(effectiveSiteIds
          ? { site_id: effectiveSiteIds[0] || null, multi_site_ids: effectiveSiteIds }
          : {}),
      });
    }

    const auditAction =
      dto.isActive === false && existing.is_active !== false
        ? 'USER_DEACTIVATED'
        : dto.isActive === true && existing.is_active === false
          ? 'USER_REACTIVATED'
          : dto.role && dto.role !== existing.role
            ? 'USER_ROLE_CHANGED'
            : dto.gajiPokok !== undefined ||
                dto.tunjangan !== undefined ||
                dto.lemburPerJam !== undefined ||
                dto.potonganBpjs !== undefined ||
                dto.potonganAlpa !== undefined ||
                dto.potonganLupaAbsen !== undefined
              ? 'USER_SALARY_UPDATED'
              : hasSiteMutation
                ? 'USER_SITE_UPDATED'
                : 'USER_UPDATED';

    await this.audit?.recordImmutableLog({
      actorId: actor?.id || null,
      action: auditAction,
      entity: 'users',
      entityId: id,
      before: this.buildAuditSnapshot(existing),
      after: this.buildAuditSnapshot(mapped),
      ipAddress: actor?.ip || null,
    });

    return mapped;
  }

  async verifyAndDeleteUser(
    dto: VerifyDeleteDto,
    actor?: UserActorContext,
  ): Promise<{ success: boolean; message: string }> {
    const executorId = actor?.id || dto.adminId;
    if (!executorId) {
      throw new UnauthorizedException('Admin pengeksekusi tidak ditemukan');
    }

    // 1. Fetch admin user and verify password
    const admin = await this.db.queryOne<any>(
      `SELECT id, username, password_hash, role FROM users WHERE id = $1`,
      [executorId],
    );

    if (!admin) {
      throw new UnauthorizedException('Admin pengeksekusi tidak ditemukan');
    }

    const isMatch = await bcrypt.compare(dto.passwordConfirm, admin.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Password verifikasi admin salah');
    }

    // 2. Verify target user exists
    const target = await this.db.queryOne<any>(
      `SELECT id, username, full_name, role, division, is_active FROM users WHERE id = $1`,
      [dto.targetUserId],
    );

    if (!target) {
      throw new NotFoundException(`Personil yang hendak dihapus tidak ditemukan`);
    }

    if (target.id === executorId) {
      throw new BadRequestException('Anda tidak dapat menghapus akun Anda sendiri.');
    }

    if (this.isSuperAdminRole(target.role) && target.is_active !== false) {
      await this.ensureNotLastActiveSuperAdmin(target.role, undefined, false);
    }

    // 3. Delete target user (cascades to user_site_assignments)
    await this.db.query(`DELETE FROM user_site_assignments WHERE user_id = $1`, [dto.targetUserId]);
    await this.db.query(`DELETE FROM users WHERE id = $1`, [dto.targetUserId]);

    await this.audit?.recordImmutableLog({
      actorId: executorId,
      action: 'USER_DELETED',
      entity: 'users',
      entityId: dto.targetUserId,
      before: this.buildAuditSnapshot(target),
      after: null,
      reason: 'Verifikasi password admin berhasil (hapus permanen)',
      ipAddress: actor?.ip || null,
    });

    this.logger.log(`User ${dto.targetUserId} (${target.full_name}) successfully deleted by admin ${executorId}`);

    return {
      success: true,
      message: `Personil ${target.full_name} berhasil dihapus dari sistem`,
    };
  }

  async getIdCardBatch(query?: { siteId?: string; division?: string; securityRank?: string }) {
    const users = await this.findAll({
      siteId: query?.siteId,
      division: query?.division,
    });

    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      division: u.division,
      securityRank: u.securityRank,
      role: u.role,
      avatarUrl: u.avatarUrl,
      siteId: u.siteId,
      siteName: u.siteName,
      qrToken: `USER-${u.id.substring(0, 8).toUpperCase()}`,
    }));
  }

  async getApprovalQueue(): Promise<any[]> {
    const rows = await this.db.query<any>(
      `SELECT 
        u.id, 
        u.nik, 
        u.username, 
        u.full_name as "fullName", 
        u.email, 
        u.phone_number as "phone", 
        u.division, 
        u.requested_role as "requestedRole",
        u.requested_division as "requestedDivision",
        u.created_at as "createdAt", 
        u.is_approved as "isApproved", 
        u.is_active as "isActive"
       FROM users u 
       WHERE u.is_approved = false AND u.rejection_reason IS NULL 
       ORDER BY u.created_at DESC`,
    );
    return rows;
  }

  async approveUser(
    userId: string,
    dto: ApproveUserDto,
    adminId?: string,
    ipAddress?: string,
  ): Promise<User> {
    const existing = await this.db.queryOne<any>(
      `SELECT id, username, role, division, is_approved, is_active FROM users WHERE id = $1`,
      [userId],
    );
    if (!existing) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    // Resolve role: could be role UUID or code
    let roleCode: string = dto.roleId;
    let roleId: string = dto.roleId;
    const roleRow = await this.db.queryOne<any>(
      `SELECT id, code FROM roles WHERE id::text = $1 OR code = $1 LIMIT 1`,
      [dto.roleId],
    );
    if (roleRow) {
      roleCode = roleRow.code;
      roleId = roleRow.id;
    }

    const effectiveRank =
      dto.division === Division.SECURITY ? dto.securityRank || SecurityRank.ANGGOTA : null;

    // Update users table
    const updated = await this.db.queryOne<any>(
      `UPDATE users SET 
        is_approved = true, 
        is_active = true, 
        role = $1, 
        division = $2, 
        security_rank = $3, 
        gaji_pokok = COALESCE($4, gaji_pokok), 
        tunjangan = COALESCE($5, tunjangan), 
        approved_by = $6, 
        approved_at = CURRENT_TIMESTAMP,
        failed_login_attempts = 0,
        locked_until = NULL,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
       RETURNING id, username, full_name as "fullName", role, division, security_rank as "securityRank", is_approved as "isApproved", is_active as "isActive"`,
      [
        roleCode,
        dto.division,
        effectiveRank,
        dto.gajiPokok ?? null,
        dto.tunjangan ?? null,
        adminId || null,
        userId,
      ],
    );

    // Assign to user_roles
    await this.db.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await this.db.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, roleId],
    );

    // Assign to user_site_assignments
    if (dto.siteId) {
      await this.db.query(`DELETE FROM user_site_assignments WHERE user_id = $1`, [userId]);
      await this.db.query(
        `INSERT INTO user_site_assignments (user_id, site_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, dto.siteId],
      );
    }

    await this.audit?.recordImmutableLog({
      actorId: adminId || null,
      action: 'USER_APPROVED',
      entity: 'users',
      entityId: userId,
      before: this.buildAuditSnapshot(existing),
      after: {
        role: roleCode,
        division: dto.division,
        siteId: dto.siteId,
        securityRank: effectiveRank,
        isApproved: true,
        isActive: true,
      },
      ipAddress: ipAddress || null,
    });

    this.logger.log(`User ${userId} (${existing.username}) approved by admin ${adminId} as ${roleCode}`);
    return this.mapUser(updated);
  }

  async rejectUser(
    userId: string,
    dto: RejectUserDto,
    adminId?: string,
    ipAddress?: string,
  ): Promise<any> {
    if (!dto.reason || dto.reason.trim() === '') {
      throw new BadRequestException('Alasan penolakan wajib diisi');
    }

    const existing = await this.db.queryOne<any>(
      `SELECT id, username, is_approved, is_active FROM users WHERE id = $1`,
      [userId],
    );
    if (!existing) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE users SET 
        is_approved = false, 
        is_active = false, 
        rejection_reason = $1, 
        approved_by = $2, 
        approved_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING id, username, rejection_reason as "rejectionReason", is_approved as "isApproved", is_active as "isActive"`,
      [dto.reason.trim(), adminId || null, userId],
    );

    await this.audit?.recordImmutableLog({
      actorId: adminId || null,
      action: 'USER_REJECTED',
      entity: 'users',
      entityId: userId,
      before: this.buildAuditSnapshot(existing),
      after: { isApproved: false, isActive: false },
      reason: dto.reason.trim(),
      ipAddress: ipAddress || null,
    });

    this.logger.log(`User ${userId} (${existing.username}) rejected by admin ${adminId}: ${dto.reason}`);
    return updated;
  }

  async getAllRoles(): Promise<RoleDefinition[]> {
    const roles = await this.db.query<any>(
      `SELECT r.id, r.code, r.name, r.description, r.is_system as "isSystem", r.is_active as "isActive", r.created_at as "createdAt"
       FROM roles r
       ORDER BY r.is_system DESC, r.name ASC`,
    );

    const rolePerms = await this.db.query<any>(
      `SELECT rp.role_id, p.code as permission_code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id`,
    );

    const permsByRole = new Map<string, string[]>();
    for (const rp of rolePerms) {
      const list = permsByRole.get(rp.role_id) || [];
      list.push(rp.permission_code);
      permsByRole.set(rp.role_id, list);
    }

    return roles.map((r) => ({
      ...r,
      permissions: permsByRole.get(r.id) || [],
    }));
  }

  async createRole(dto: { code: string; name: string; description?: string; permissions?: string[] }): Promise<RoleDefinition> {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.db.queryOne(`SELECT id FROM roles WHERE code = $1`, [code]);
    if (existing) {
      throw new BadRequestException(`Role with code ${code} already exists`);
    }

    const role = await this.db.queryOne<any>(
      `INSERT INTO roles (code, name, description, is_system, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, false, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       RETURNING id, code, name, description, is_system as "isSystem", is_active as "isActive"`,
      [code, dto.name.trim(), dto.description || null],
    );

    if (dto.permissions && dto.permissions.length > 0) {
      for (const permCode of dto.permissions) {
        await this.db.query(
          `INSERT INTO role_permissions (role_id, permission_id)
           SELECT $1, id FROM permissions WHERE code = $2
           ON CONFLICT DO NOTHING`,
          [role.id, permCode],
        );
      }
    }

    return {
      ...role,
      permissions: dto.permissions || [],
    };
  }

  async getAllPermissions(): Promise<PermissionDefinition[]> {
    return this.db.query<PermissionDefinition>(
      `SELECT id, code, name, category, description, created_at as "createdAt"
       FROM permissions
       ORDER BY category ASC, name ASC`,
    );
  }

  async updateRole(
    roleId: string,
    dto: { name?: string; description?: string; permissions?: string[]; isActive?: boolean },
  ): Promise<RoleDefinition> {
    const existing = await this.db.queryOne<any>(
      `SELECT id, code, name, description, is_system, is_active FROM roles WHERE id::text = $1 OR code = $1`,
      [roleId],
    );
    if (!existing) {
      throw new NotFoundException(`Role with ID ${roleId} not found`);
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE roles SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        is_active = COALESCE($3, is_active),
        updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING id, code, name, description, is_system as "isSystem", is_active as "isActive"`,
      [dto.name?.trim() || null, dto.description || null, dto.isActive, existing.id],
    );

    if (dto.permissions !== undefined) {
      await this.db.query(`DELETE FROM role_permissions WHERE role_id = $1`, [existing.id]);
      if (dto.permissions.length > 0) {
        for (const permCode of dto.permissions) {
          await this.db.query(
            `INSERT INTO role_permissions (role_id, permission_id)
             SELECT $1, id FROM permissions WHERE code = $2
             ON CONFLICT DO NOTHING`,
            [existing.id, permCode],
          );
        }
      }
    }

    const permRows = await this.db.query<{ code: string }>(
      `SELECT p.code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = $1`,
      [existing.id],
    );

    return {
      ...updated,
      permissions: permRows.map((r) => r.code),
    };
  }

  async assignUserRole(userId: string, roleIdOrCode: string): Promise<User> {
    const user = await this.db.queryOne<any>(
      `SELECT id, username, role, is_active FROM users WHERE id = $1`,
      [userId],
    );
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const roleRow = await this.db.queryOne<any>(
      `SELECT id, code, name FROM roles WHERE id::text = $1 OR code = $1 LIMIT 1`,
      [roleIdOrCode],
    );
    if (!roleRow) {
      throw new NotFoundException(`Role ${roleIdOrCode} not found`);
    }

    if (user.role === 'ADMIN_SUPER' && roleRow.code !== 'ADMIN_SUPER') {
      const activeSuperAdminCount = await this.db.queryOne<{ count: string }>(
        `SELECT COUNT(*) as count FROM users WHERE role = 'ADMIN_SUPER' AND is_active = true`,
      );
      if (parseInt(activeSuperAdminCount?.count || '0', 10) <= 1) {
        throw new BadRequestException(
          'Tidak dapat mengubah atau mencabut hak akses Super Administrator terakhir yang aktif.',
        );
      }
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2
       RETURNING id, username, full_name as "fullName", role, division, is_approved as "isApproved", is_active as "isActive"`,
      [roleRow.code, userId],
    );

    await this.db.query(`DELETE FROM user_roles WHERE user_id = $1`, [userId]);
    await this.db.query(
      `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, roleRow.id],
    );

    this.logger.log(`User ${userId} assigned role ${roleRow.code}`);
    return this.mapUser(updated);
  }

  async deactivateRole(roleId: string): Promise<{ id: string; code: string; isActive: boolean }> {
    const existing = await this.db.queryOne<any>(
      `SELECT id, code, is_system FROM roles WHERE id::text = $1 OR code = $1`,
      [roleId],
    );
    if (!existing) {
      throw new NotFoundException(`Role with ID ${roleId} not found`);
    }

    if (existing.code === 'ADMIN_SUPER') {
      throw new BadRequestException('Peran sistem inti ADMIN_SUPER tidak dapat dinonaktifkan.');
    }

    const updated = await this.db.queryOne<any>(
      `UPDATE roles SET is_active = false, updated_at = CURRENT_TIMESTAMP WHERE id = $1
       RETURNING id, code, is_active as "isActive"`,
      [existing.id],
    );

    const isActive = updated.isActive !== undefined ? updated.isActive : updated.is_active;
    return {
      id: updated.id,
      code: updated.code,
      isActive: Boolean(isActive),
    };
  }
}
