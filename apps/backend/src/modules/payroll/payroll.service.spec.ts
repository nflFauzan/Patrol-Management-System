import { ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { PayrollService, WorkRuleConfig } from './payroll.service';

describe('PayrollService', () => {
  let service: PayrollService;
  let mockDb: { query: jest.Mock; queryOne: jest.Mock };
  let mockAudit: { recordImmutableLog: jest.Mock };

  const baseRule: WorkRuleConfig = {
    effectiveDate: '2026-12-01',
    workHoursPerDay: 8,
    graceMinutes: 15,
    latePenaltyPerEvent: 25000,
    mealAllowancePerDay: 25000,
    overtimeRatePerHour: 25000,
    performanceBonusEnabled: true,
    performanceBonusAmount: 300000,
  };

  beforeEach(() => {
    mockDb = { query: jest.fn(), queryOne: jest.fn() };
    mockAudit = { recordImmutableLog: jest.fn().mockResolvedValue(undefined) };
    service = new PayrollService(
      mockDb as unknown as DatabaseService,
      mockAudit as unknown as AuditService,
    );
  });

  it('pays 0 base/meal/bonus when hadirDays = 0 (fixes H=0 paid full bug)', () => {
    const res = service.computeEmployeePayrollItem({
      gajiPokok: 8000000,
      fixedAllowance: 2000000,
      bpjsDeduction: 150000,
      hadirDays: 0,
      lateEvents: 0,
      absentDays: 0,
      forgotClockOutDays: 0,
      overtimeHours: 0,
      hasFraudFlag: false,
      activeLoanBalance: 500000,
      loanMonthlyInstallment: 200000,
      rule: baseRule,
    });

    expect(res.basePay).toBe(0);
    expect(res.mealAllowance).toBe(0);
    expect(res.performanceBonus).toBe(0);
    expect(res.netPay).toBe(0);
  });

  it('calculates per-late-event penalty, overtime, performance bonus toggle, and kasbon deduction', () => {
    const res = service.computeEmployeePayrollItem({
      gajiPokok: 4400000,
      fixedAllowance: 500000,
      bpjsDeduction: 150000,
      hadirDays: 22,
      lateEvents: 2, // 2 x 25,000 = 50,000
      absentDays: 0,
      forgotClockOutDays: 0,
      overtimeHours: 4, // 4 x 25,000 = 100,000
      hasFraudFlag: false,
      activeLoanBalance: 500000,
      loanMonthlyInstallment: 200000,
      rule: baseRule,
      usePerformanceBonus: true,
    });

    // base: 4,400,000 + meal: 22*25k (550,000) + fixed: 500,000 + OT: 100,000 + bonus: 300,000 = 5,850,000
    expect(res.grossPay).toBe(5850000);
    expect(res.lateDeduction).toBe(50000);
    expect(res.loanDeduction).toBe(200000);
    // net = 5,850,000 - 50,000 - 150,000 - 200,000 = 5,450,000
    expect(res.netPay).toBe(5450000);
  });

  it('withholds performance bonus when employee has fraud flag or toggle is false', () => {
    const flagged = service.computeEmployeePayrollItem({
      gajiPokok: 4400000,
      fixedAllowance: 500000,
      bpjsDeduction: 150000,
      hadirDays: 22,
      lateEvents: 0,
      absentDays: 0,
      forgotClockOutDays: 0,
      overtimeHours: 0,
      hasFraudFlag: true,
      activeLoanBalance: 0,
      loanMonthlyInstallment: 0,
      rule: baseRule,
      usePerformanceBonus: true,
    });
    expect(flagged.performanceBonus).toBe(0);

    const toggledOff = service.computeEmployeePayrollItem({
      gajiPokok: 4400000,
      fixedAllowance: 500000,
      bpjsDeduction: 150000,
      hadirDays: 22,
      lateEvents: 0,
      absentDays: 0,
      forgotClockOutDays: 0,
      overtimeHours: 0,
      hasFraudFlag: false,
      activeLoanBalance: 0,
      loanMonthlyInstallment: 0,
      rule: baseRule,
      usePerformanceBonus: false,
    });
    expect(toggledOff.performanceBonus).toBe(0);
  });

  it('blocks recalculation when payroll period is already LOCKED', async () => {
    mockDb.queryOne.mockResolvedValueOnce({ id: 'p-1', status: 'LOCKED' });
    await expect(service.calculateAndSaveDraft('admin-1', 12, 2026)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
