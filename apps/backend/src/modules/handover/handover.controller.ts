import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { User, UserRole } from '@patrol/types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { HandoverService, CreateHandoverDto } from './handover.service';

@Controller('handovers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HandoverController {
  constructor(private readonly handoverService: HandoverService) {}

  @Get()
  async list(
    @Query('siteId') siteId?: string,
    @Query('division') division?: string,
    @Query('limit') limit?: number,
  ) {
    return this.handoverService.getHandovers(siteId, division, limit);
  }

  @Get('open-issues')
  async getOpenIssues(@Query('siteId') siteId: string) {
    return this.handoverService.getOpenIssues(siteId);
  }

  @Post()
  async create(@CurrentUser() user: User, @Body() body: CreateHandoverDto) {
    return this.handoverService.createHandover(user.id, body);
  }

  @Patch(':id/accept')
  async accept(@Param('id') id: string, @CurrentUser() user: User) {
    return this.handoverService.acceptHandover(id, user.id, user.role);
  }

  @Patch(':id/review')
  @Roles(UserRole.ADMIN_SUPER, UserRole.OPS_MANAGER, UserRole.SITE_SUPERVISOR, UserRole.ADMIN_AREA)
  async review(@Param('id') id: string, @CurrentUser() user: User) {
    return this.handoverService.reviewHandover(id, user.id);
  }
}
