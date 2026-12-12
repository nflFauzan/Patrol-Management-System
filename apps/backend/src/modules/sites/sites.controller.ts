import { Controller, Get, Post, Put, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { SitesService } from './sites.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole, Site, SiteDetailResponse, SiteRoleOption, User } from '@patrol/types';

@Controller('sites')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SitesController {
  constructor(private sitesService: SitesService) {}

  @Get()
  async getAll(@Query('includeInactive') includeInactive?: string): Promise<Site[]> {
    return this.sitesService.findAll(includeInactive === 'true');
  }

  @Get('shift-roles')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async getShiftRoles(): Promise<SiteRoleOption[]> {
    return this.sitesService.getShiftRoleOptions();
  }

  @Get(':id/detail')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
  )
  async getDetail(@Param('id') id: string): Promise<SiteDetailResponse> {
    return this.sitesService.getDetail(id);
  }

  @Get(':id')
  async getById(@Param('id') id: string): Promise<Site> {
    return this.sitesService.findById(id);
  }

  @Post()
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async create(@Body() body: Partial<Site>): Promise<Site> {
    return this.sitesService.create(body);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async update(
    @Param('id') id: string,
    @Body() body: Partial<Site>,
    @CurrentUser() user: User,
  ): Promise<Site> {
    await this.sitesService.assertUserCanManageSite(id, user);
    return this.sitesService.update(id, body);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async patch(
    @Param('id') id: string,
    @Body() body: Partial<Site>,
    @CurrentUser() user: User,
  ): Promise<Site> {
    await this.sitesService.assertUserCanManageSite(id, user);
    return this.sitesService.update(id, body);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async remove(
    @Param('id') id: string,
    @Query('permanent') permanent: string | undefined,
    @CurrentUser() user: User,
  ): Promise<{ id: string; deleted: boolean; permanent?: boolean }> {
    await this.sitesService.assertUserCanManageSite(id, user);
    return this.sitesService.remove(id, permanent === 'true');
  }

  @Post(':id/verify-geofence')
  async verifyGeofence(
    @Param('id') id: string,
    @Body() body: { latitude: number; longitude: number },
  ) {
    return this.sitesService.verifyGeofence(id, body.latitude, body.longitude);
  }
}
