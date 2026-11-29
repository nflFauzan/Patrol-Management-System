import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { SosService } from './sos.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User, UserRole } from '@patrol/types';

@Controller('sos')
@UseGuards(JwtAuthGuard)
export class SosController {
  constructor(private sosService: SosService) {}

  @Post('trigger')
  async trigger(
    @CurrentUser() user: User,
    @Body() body: { siteId: string; latitude: number; longitude: number; message?: string },
  ) {
    return this.sosService.triggerSos(user.id, body);
  }

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return this.sosService.getVapidPublicKey();
  }

  @Post('push-subscribe')
  async subscribePush(
    @CurrentUser() user: User,
    @Body() body: { endpoint: string; keys: { p256dh: string; auth: string }; userAgent?: string },
  ) {
    return this.sosService.subscribePush(user.id, (user as any).siteId || null, user.role, body);
  }

  @Delete('push-unsubscribe')
  async unsubscribePush(@Body() body: { endpoint: string }) {
    return this.sosService.unsubscribePush(body.endpoint);
  }

  @Get('active')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async getActive() {
    return this.sosService.getActiveAlerts();
  }

  @Get('logs')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async getLogs(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('siteId') siteId?: string,
    @Query('status') status?: string,
  ) {
    return this.sosService.getEmergencyLogs({ page, limit, search, siteId, status });
  }

  @Get('logs/:id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async getDetail(@Param('id') id: string) {
    return this.sosService.getSosDetail(id);
  }

  @Post(':id/acknowledge')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async acknowledge(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.sosService.acknowledgeAlert(id, user.id);
  }

  @Post(':id/resolve')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async resolve(
    @Param('id') id: string,
    @Body() body: { resolutionNotes: string; isFalseAlarm?: boolean },
  ) {
    return this.sosService.resolveAlert(id, body.resolutionNotes, body.isFalseAlarm);
  }
}
