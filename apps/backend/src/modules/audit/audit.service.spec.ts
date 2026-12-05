import { DatabaseService } from '../../database/database.service';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;
  let mockDb: { query: jest.Mock };

  beforeEach(() => {
    mockDb = { query: jest.fn().mockResolvedValue([]) };
    service = new AuditService(mockDb as unknown as DatabaseService);
  });

  it('masks sensitive keys (password, token, photoBase64) before storing', () => {
    const sanitized = service.sanitizePayload({
      fullName: 'Hendra',
      password: 'secret123',
      photoBase64: 'data:image/jpeg;base64,AAA',
      nested: { token: 'jwt-abc', status: 'LOCKED' },
    });

    expect(sanitized).toEqual({
      fullName: 'Hendra',
      password: '[REDACTED]',
      photoBase64: '[REDACTED]',
      nested: { token: '[REDACTED]', status: 'LOCKED' },
    });
  });

  it('inserts an append-only audit log record with sanitized JSON', async () => {
    await service.recordImmutableLog({
      actorId: 'admin-1',
      action: 'PAYROLL_LOCKED',
      entity: 'payroll_periods',
      entityId: 'period-12-2026',
      before: { status: 'DRAFT' },
      after: { status: 'LOCKED', token: 'secret' },
      reason: 'Finalized December payroll',
      ipAddress: '127.0.0.1',
    });

    expect(mockDb.query).toHaveBeenCalledTimes(1);
    const [sql, params] = mockDb.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO audit_logs');
    expect(params[0]).toBe('admin-1');
    expect(params[1]).toBe('PAYROLL_LOCKED');
    expect(params[5]).toContain('[REDACTED]');
  });
});
