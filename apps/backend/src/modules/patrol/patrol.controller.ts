import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { PatrolService, RecordScanDto } from './patrol.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User, UserRole } from '@patrol/types';

@Controller('patrol')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PatrolController {
  constructor(private patrolService: PatrolService) {}

  @Get('logs')
  async getLogs(
    @Query('siteId') siteId?: string,
    @Query('userId') userId?: string,
    @Query('checkpointId') checkpointId?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('limit') limit?: string,
  ) {
    return this.patrolService.getLogs({ siteId, userId, checkpointId, dateFrom, dateTo, limit });
  }

  @Get('hourly-monitoring')
  async getHourlyMonitoring(
    @Query('date') date?: string,
    @Query('siteId') siteId?: string,
  ) {
    return this.patrolService.getHourlyMonitoringMatrix(date, siteId);
  }

  @Post('scan')
  async recordScan(
    @CurrentUser() user: User,
    @Body() body: RecordScanDto,
  ) {
    return this.patrolService.recordScan(user.id, body);
  }

  @Get('incidents')
  async getIncidents(@Query('siteId') siteId?: string) {
    return this.patrolService.getIncidentTickets(siteId);
  }

  @Get('review-queue')
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async getReviewQueue(
    @Query('siteId') siteId?: string,
    @Query('limit') limit?: number,
  ) {
    return this.patrolService.getReviewQueue(siteId, limit);
  }

  @Get('records')
  async getRecords(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('siteName') siteName?: string,
    @Query('search') search?: string,
  ) {
    return this.patrolService.getPatrolRecords({ page, limit, siteName, search });
  }

  @Get(':id/detail')
  async getDetail(@Param('id') id: string) {
    return this.patrolService.getPatrolDetail(id);
  }

  @Post(':id/tl')
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async updateTl(
    @Param('id') id: string,
    @Body('notes') notes?: string,
  ) {
    return this.patrolService.updateTindakLanjut(id, notes);
  }

  @Patch('incidents/:id/resolve')
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async resolveIncident(
    @Param('id') ticketId: string,
    @CurrentUser() user: User,
    @Body('notes') notes: string,
  ) {
    return this.patrolService.resolveIncidentTicket(ticketId, user.id, notes || 'Insiden selesai ditangani.');
  }
}
