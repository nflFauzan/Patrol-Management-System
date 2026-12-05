import { ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { HandoverService } from './handover.service';
import { UserRole } from '@patrol/types';

describe('HandoverService', () => {
  let service: HandoverService;
  let mockDb: { query: jest.Mock; queryOne: jest.Mock };
  let mockAudit: { recordImmutableLog: jest.Mock };

  beforeEach(() => {
    mockDb = { query: jest.fn(), queryOne: jest.fn() };
    mockAudit = { recordImmutableLog: jest.fn().mockResolvedValue(undefined) };
    service = new HandoverService(
      mockDb as unknown as DatabaseService,
      mockAudit as unknown as AuditService,
    );
  });

  it('creates a shift handover for any division and records audit log', async () => {
    mockDb.queryOne.mockResolvedValueOnce({
      id: 'ho-1',
      division: 'CLEANING',
      status: 'PENDING_ACCEPTANCE',
    });

    const created = await service.createHandover('u-clean-1', {
      siteId: 'site-1',
      division: 'CLEANING',
      shiftName: 'Pagi',
      checklist: [{ label: 'Stok sabun', ok: true }],
      openIssues: [{ title: 'Kran Lt 2 bocor', priority: 'HIGH' }],
    });

    expect(created.id).toBe('ho-1');
    expect(mockAudit.recordImmutableLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HANDOVER_CREATED', entity: 'shift_handovers' }),
    );
  });

  it('prevents outgoing officer from self-accepting their own handover', async () => {
    mockDb.queryOne.mockResolvedValueOnce({
      id: 'ho-1',
      danru_id: 'u-1',
      status: 'PENDING_ACCEPTANCE',
    });

    await expect(
      service.acceptHandover('ho-1', 'u-1', UserRole.SECURITY_OFFICER),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows incoming officer to accept handover and records audit log', async () => {
    mockDb.queryOne
      .mockResolvedValueOnce({ id: 'ho-1', danru_id: 'u-1', status: 'PENDING_ACCEPTANCE' })
      .mockResolvedValueOnce({ id: 'ho-1', status: 'ACCEPTED', acceptedBy: 'u-2' });

    const res = await service.acceptHandover('ho-1', 'u-2', UserRole.SECURITY_OFFICER);
    expect(res.status).toBe('ACCEPTED');
    expect(mockAudit.recordImmutableLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'HANDOVER_ACCEPTED', actorId: 'u-2' }),
    );
  });
});
