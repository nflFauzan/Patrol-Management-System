import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

export interface AuditLogInput {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
  reason?: string | null;
  ipAddress?: string | null;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'passwordconfirm',
  'token',
  'accesstoken',
  'refreshtoken',
  'photobase64',
  'attachmentbase64',
]);

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly db: DatabaseService) {}

  sanitizePayload(data?: Record<string, any> | null): Record<string, any> | null {
    if (!data || typeof data !== 'object') return null;
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        clean[k] = '[REDACTED]';
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        clean[k] = this.sanitizePayload(v);
      } else {
        clean[k] = v;
      }
    }
    return clean;
  }

  async recordImmutableLog(input: AuditLogInput): Promise<void> {
    try {
      const beforeJson = this.sanitizePayload(input.before);
      const afterJson = this.sanitizePayload(input.after);
      await this.db.query(
        `INSERT INTO audit_logs (actor_id, action, entity, entity_id, before_json, after_json, reason, ip_address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.actorId || null,
          input.action,
          input.entity,
          input.entityId || null,
          beforeJson ? JSON.stringify(beforeJson) : null,
          afterJson ? JSON.stringify(afterJson) : null,
          input.reason || null,
          input.ipAddress || null,
        ],
      );
    } catch (err: any) {
      // Never lose visibility if audit table insert fails
      this.logger.error(`Failed to write audit log (${input.action}): ${err.message}`);
    }
  }

  async queryLogs(query?: { entity?: string; actorId?: string; limit?: number }) {
    const safeLimit = Math.min(Math.max(Number(query?.limit) || 50, 1), 200);
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let idx = 1;

    if (query?.entity) {
      conditions.push(`al.entity = $${idx++}`);
      params.push(query.entity);
    }
    if (query?.actorId) {
      conditions.push(`al.actor_id = $${idx++}`);
      params.push(query.actorId);
    }

    return this.db.query(
      `SELECT
         al.id,
         al.actor_id AS "actorId",
         u.full_name AS "actorName",
         u.role AS "actorRole",
         al.action,
         al.entity,
         al.entity_id AS "entityId",
         al.before_json AS "beforeJson",
         al.after_json AS "afterJson",
         al.reason,
         al.ip_address AS "ipAddress",
         al.created_at AS "createdAt"
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY al.created_at DESC
       LIMIT ${safeLimit}`,
      params,
    );
  }
}
