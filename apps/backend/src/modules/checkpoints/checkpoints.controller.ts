import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { CheckpointsService, CheckpointItem } from './checkpoints.service';
import { CreateCheckpointDto } from './dto/create-checkpoint.dto';
import { UpdateCheckpointDto } from './dto/update-checkpoint.dto';
import { BulkImportCheckpointsDto } from './dto/bulk-import-checkpoints.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@patrol/types';

@Controller('checkpoints')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CheckpointsController {
  constructor(private checkpointsService: CheckpointsService) {}

  @Get()
  async getAll(
    @Query('category') category?: string,
    @Query('siteId') siteId?: string,
    @Query('search') search?: string,
  ): Promise<CheckpointItem[]> {
    return this.checkpointsService.findAll({ category, siteId, search });
  }

  @Get('site/:siteId')
  async getBySite(
    @Param('siteId') siteId: string,
    @Query('category') category?: string,
  ): Promise<CheckpointItem[]> {
    return this.checkpointsService.findBySite(siteId, category);
  }

  @Get('scan/:qrToken')
  async getByQrToken(@Param('qrToken') qrToken: string): Promise<CheckpointItem> {
    return this.checkpointsService.findByQrToken(qrToken);
  }

  @Get(':id')
  async getById(@Param('id') id: string): Promise<CheckpointItem> {
    return this.checkpointsService.findById(id);
  }

  @Post()
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
  )
  async create(@Body() body: CreateCheckpointDto): Promise<CheckpointItem> {
    return this.checkpointsService.create(body);
  }

  @Patch(':id')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
  )
  async update(
    @Param('id') id: string,
    @Body() body: UpdateCheckpointDto,
  ): Promise<CheckpointItem> {
    return this.checkpointsService.update(id, body);
  }

  @Delete(':id')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
  )
  async remove(@Param('id') id: string) {
    return this.checkpointsService.remove(id);
  }

  @Post('bulk-import')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
  )
  async bulkImport(@Body() body: BulkImportCheckpointsDto) {
    return this.checkpointsService.bulkImport(body.items || []);
  }

  @Get('template/csv')
  async getTemplate() {
    return { templateCsv: this.checkpointsService.getImportTemplate() };
  }
}
