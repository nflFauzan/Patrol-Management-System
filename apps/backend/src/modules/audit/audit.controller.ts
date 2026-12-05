import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@patrol/types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuditService } from './audit.service';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN_SUPER, 'HRD_PAYROLL' as any)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  async getAuditLogs(
    @Query('entity') entity?: string,
    @Query('actorId') actorId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.auditService.queryLogs({ entity, actorId, limit });
  }
}
