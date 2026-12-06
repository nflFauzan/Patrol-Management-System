import { Controller, Post, Body, Get, Patch, Param, Query, UseGuards, HttpCode, HttpStatus, Res, ForbiddenException } from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { AuthService } from './auth.service';
import { LoginRequestDto, LoginResponseDto, RegisterRequestDto, User, UserRole } from '@patrol/types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterRequestDto): Promise<User> {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginRequestDto): Promise<LoginResponseDto> {
    return this.authService.login(dto);
  }

  @Post('verify-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyPassword(
    @CurrentUser() user: User,
    @Body('password') password: string,
  ): Promise<{ valid: boolean }> {
    return this.authService.verifyCurrentPassword(user.id, password);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@CurrentUser() user: User): Promise<User> {
    return this.authService.getProfile(user.id);
  }

  @Get('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async getUsers(
    @Query('siteId') siteId?: string,
    @Query('division') division?: string,
  ): Promise<User[]> {
    return this.authService.getAllUsers(siteId, division);
  }

  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async createUser(@Body() body: any): Promise<User> {
    return this.authService.createUser(body);
  }

  @Post('bulk-import')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN_SUPER, UserRole.ADMIN_AREA, UserRole.OPS_MANAGER)
  async bulkImport(@Body() body: { items: any[] }) {
    return this.authService.bulkImportPersonil(body.items || []);
  }

  @Get('template/csv')
  async getTemplate() {
    return { templateCsv: this.authService.getPersonilTemplate() };
  }

  @Get('template/excel')
  async getExcelTemplate(@Res() reply: FastifyReply) {
    const sites = await this.authService.getActiveSites();
    const buffer = await this.authService.generatePersonilExcelTemplate(sites);
    reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    reply.header('Content-Disposition', 'attachment; filename="Template_Personil.xlsx"');
    return reply.send(buffer);
  }

  @Patch('users/:id/password')
  @UseGuards(JwtAuthGuard)
  async updatePassword(
    @Param('id') userId: string,
    @Body('password') password: string,
    @CurrentUser() currentUser: User,
  ) {
    if (currentUser.id !== userId && currentUser.role !== UserRole.ADMIN_SUPER) {
      throw new ForbiddenException('Anda tidak berhak mengubah kata sandi akun lain.');
    }
    const success = await this.authService.updatePassword(userId, password);
    return { success };
  }

  @Patch('users/:id/photo')
  @UseGuards(JwtAuthGuard)
  async updatePhoto(
    @Param('id') userId: string,
    @Body('photoKey') photoKey: string,
    @CurrentUser() currentUser: User,
  ) {
    if (currentUser.id !== userId && currentUser.role !== UserRole.ADMIN_SUPER) {
      throw new ForbiddenException('Anda tidak berhak mengubah foto profil akun lain.');
    }
    const success = await this.authService.updatePhoto(userId, photoKey);
    return { success };
  }
}

