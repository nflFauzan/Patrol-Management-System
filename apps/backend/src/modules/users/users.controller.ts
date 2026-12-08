import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { VerifyDeleteDto } from './dto/verify-delete.dto';
import { ApproveUserPayloadDto, RejectUserPayloadDto } from './dto/approval.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole, User } from '@patrol/types';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private isFinanceAdmin(caller?: User): boolean {
    const role = String(caller?.role || '').toUpperCase();
    return (
      role === UserRole.ADMIN_SUPER ||
      role === UserRole.HRD_PAYROLL ||
      role === 'SUPER_ADMIN'
    );
  }

  private stripSalaryFieldsFromPayload<T extends Record<string, any>>(dto: T, caller?: User): T {
    if (this.isFinanceAdmin(caller)) return dto;
    const {
      gajiPokok,
      tunjangan,
      lemburPerJam,
      potonganBpjs,
      potonganAlpa,
      potonganLupaAbsen,
      ...safeDto
    } = dto;
    return safeDto as T;
  }

  private sanitizeSalaryIfNonFinance(target: User, caller?: User): User {
    if (this.isFinanceAdmin(caller)) return target;
    const {
      gajiPokok,
      tunjangan,
      lemburPerJam,
      potonganBpjs,
      potonganAlpa,
      potonganLupaAbsen,
      ...safeUser
    } = target as any;
    return safeUser as User;
  }

  @Get('approval-queue')
  @Permissions('USER:APPROVE')
  async getApprovalQueue(): Promise<any[]> {
    return this.usersService.getApprovalQueue();
  }

  @Post(':id/approve')
  @Permissions('USER:APPROVE')
  async approveUser(
    @Param('id') id: string,
    @Body() dto: ApproveUserPayloadDto,
    @Request() req: any,
    @CurrentUser() caller?: User,
  ): Promise<any> {
    const adminId = caller?.id || req.user?.id || req.user?.sub;
    const safeDto = this.stripSalaryFieldsFromPayload(dto as any, caller || req?.user);
    return this.usersService.approveUser(id, safeDto, adminId, req?.ip);
  }

  @Post(':id/reject')
  @Permissions('USER:APPROVE')
  async rejectUser(
    @Param('id') id: string,
    @Body() dto: RejectUserPayloadDto,
    @Request() req: any,
    @CurrentUser() caller?: User,
  ): Promise<any> {
    const adminId = caller?.id || req.user?.id || req.user?.sub;
    return this.usersService.rejectUser(id, dto, adminId, req?.ip);
  }

  // RBAC Role & Permission Management Endpoints
  @Get('rbac/roles')
  @Permissions('RBAC:MANAGE', 'DATA_INDUK:VIEW')
  async getRoles(): Promise<any[]> {
    return this.usersService.getAllRoles();
  }

  @Post('rbac/roles')
  @Permissions('RBAC:MANAGE')
  async createRole(
    @Body() dto: { code: string; name: string; description?: string; permissions?: string[] },
  ): Promise<any> {
    return this.usersService.createRole(dto);
  }

  @Put('rbac/roles/:id')
  @Permissions('RBAC:MANAGE')
  async updateRole(
    @Param('id') id: string,
    @Body() dto: { name?: string; description?: string; permissions?: string[]; isActive?: boolean },
  ): Promise<any> {
    return this.usersService.updateRole(id, dto);
  }

  @Delete('rbac/roles/:id')
  @Permissions('RBAC:MANAGE')
  async deactivateRole(@Param('id') id: string): Promise<any> {
    return this.usersService.deactivateRole(id);
  }

  @Get('rbac/permissions')
  @Permissions('RBAC:MANAGE', 'DATA_INDUK:VIEW')
  async getPermissions(): Promise<any[]> {
    return this.usersService.getAllPermissions();
  }

  @Put(':id/role')
  @Permissions('RBAC:MANAGE')
  async assignUserRole(
    @Param('id') userId: string,
    @Body('roleId') roleId: string,
  ): Promise<User> {
    return this.usersService.assignUserRole(userId, roleId);
  }

  @Get('id-card-batch')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
    UserRole.HRD_PAYROLL,
  )
  async getIdCardBatch(
    @Query('siteId') siteId?: string,
    @Query('division') division?: string,
    @Query('securityRank') securityRank?: string,
  ) {
    return this.usersService.getIdCardBatch({ siteId, division, securityRank });
  }

  @Get()
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
    UserRole.HRD_PAYROLL,
  )
  async getAll(
    @CurrentUser() caller: User,
    @Query('siteId') siteId?: string,
    @Query('division') division?: string,
    @Query('search') search?: string,
  ): Promise<User[]> {
    const users = await this.usersService.findAll({ siteId, division, search });
    return users.map((u) => this.sanitizeSalaryIfNonFinance(u, caller));
  }

  @Get(':id')
  @Roles(
    UserRole.ADMIN_SUPER,
    UserRole.ADMIN_AREA,
    UserRole.OPS_MANAGER,
    UserRole.SITE_SUPERVISOR,
    UserRole.HRD_PAYROLL,
  )
  async getById(
    @Param('id') id: string,
    @CurrentUser() caller: User,
  ): Promise<User> {
    const user = await this.usersService.findById(id);
    return this.sanitizeSalaryIfNonFinance(user, caller);
  }

  @Post()
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER, UserRole.HRD_PAYROLL)
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() caller?: User,
    @Request() req?: any,
  ): Promise<User> {
    const effectiveCaller = caller || req?.user;
    const safeDto = this.stripSalaryFieldsFromPayload(dto, effectiveCaller);
    const created = await this.usersService.create(safeDto, {
      id: effectiveCaller?.id || req?.user?.sub || null,
      ip: req?.ip || null,
    });
    return this.sanitizeSalaryIfNonFinance(created, effectiveCaller);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER, UserRole.HRD_PAYROLL)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() caller?: User,
    @Request() req?: any,
  ): Promise<User> {
    const effectiveCaller = caller || req?.user;
    const safeDto = this.stripSalaryFieldsFromPayload(dto, effectiveCaller);
    const updated = await this.usersService.update(id, safeDto, {
      id: effectiveCaller?.id || req?.user?.sub || null,
      ip: req?.ip || null,
    });
    return this.sanitizeSalaryIfNonFinance(updated, effectiveCaller);
  }

  @Post('verify-delete')
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async verifyAndDelete(
    @Request() req: any,
    @Body() dto: VerifyDeleteDto,
    @CurrentUser() caller?: User,
  ) {
    const adminId = caller?.id || req.user?.id || req.user?.sub || dto.adminId;
    return this.usersService.verifyAndDeleteUser(
      {
        adminId,
        targetUserId: dto.targetUserId,
        passwordConfirm: dto.passwordConfirm,
      },
      {
        id: adminId || null,
        ip: req?.ip || null,
      },
    );
  }
}
