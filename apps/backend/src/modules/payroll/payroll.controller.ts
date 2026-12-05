import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { User, UserRole } from '@patrol/types';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PayrollService, WorkRuleConfig } from './payroll.service';

@Controller('payroll')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN_SUPER, 'HRD_PAYROLL' as any)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get('work-rules')
  async getWorkRule(@Query('siteId') siteId?: string) {
    return this.payrollService.getActiveWorkRule(siteId);
  }

  @Post('work-rules')
  async saveWorkRule(@CurrentUser() user: User, @Body() body: Partial<WorkRuleConfig>) {
    return this.payrollService.saveWorkRule(user.id, body);
  }

  @Get('preflight')
  async getPreflight(@Query('month') month: string, @Query('year') year: string) {
    const now = new Date();
    return this.payrollService.getPreflightCheck(
      Number(month) || now.getMonth() + 1,
      Number(year) || now.getFullYear(),
    );
  }

  @Post('calculate')
  async calculateDraft(
    @CurrentUser() user: User,
    @Body() body: { month: number; year: number; usePerformanceBonus?: boolean },
  ) {
    return this.payrollService.calculateAndSaveDraft(
      user.id,
      Number(body.month),
      Number(body.year),
      body.usePerformanceBonus,
    );
  }

  @Post('periods/:id/lock')
  async lockPeriod(@CurrentUser() user: User, @Param('id') periodId: string) {
    return this.payrollService.lockPeriod(user.id, periodId);
  }

  @Get('loans')
  async getLoans() {
    return this.payrollService.getLoans();
  }

  @Post('loans')
  async createLoan(
    @CurrentUser() user: User,
    @Body() body: { userId: string; principalAmount: number; monthlyInstallment: number; notes?: string },
  ) {
    return this.payrollService.createLoan(user.id, body);
  }
}
