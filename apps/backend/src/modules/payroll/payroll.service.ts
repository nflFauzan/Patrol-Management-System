import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { DEFAULT_TIMEZONE, getLocalDateStr } from '../../common/utils/timezone.util';

export interface WorkRuleConfig {
  id?: string;
  siteId?: string | null;
  effectiveDate: string;
  workHoursPerDay: number;
  graceMinutes: number;
  latePenaltyPerEvent: number;
  mealAllowancePerDay: number;
  overtimeRatePerHour: number;
  performanceBonusEnabled: boolean;
  performanceBonusAmount: number;
}

export interface PayrollItemCalculationInput {
  gajiPokok: number;
  fixedAllowance: number;
  bpjsDeduction: number;
  hadirDays: number;
  lateEvents: number;
  absentDays: number;
  forgotClockOutDays: number;
  overtimeHours: number;
  hasFraudFlag: boolean;
  activeLoanBalance: number;
  loanMonthlyInstallment: number;
  standardWorkingDays?: number;
  rule: WorkRuleConfig;
  usePerformanceBonus?: boolean;
}

@Injectable()
export class PayrollService {
  constructor(
    private readonly db: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  computeEmployeePayrollItem(input: PayrollItemCalculationInput) {
    const stdDays = Math.max(input.standardWorkingDays || 22, 1);
    const ratio = input.hadirDays <= 0 ? 0 : Math.min(input.hadirDays / stdDays, 1);

    const basePay = Math.round(input.gajiPokok * ratio);
    const mealAllowance = Math.round(input.hadirDays * input.rule.mealAllowancePerDay);
    const fixedAllowance = input.hadirDays > 0 ? Math.round(input.fixedAllowance) : 0;
    const overtimePay = Math.round(input.overtimeHours * input.rule.overtimeRatePerHour);

    const bonusActive =
      input.usePerformanceBonus !== undefined
        ? input.usePerformanceBonus
        : input.rule.performanceBonusEnabled;

    const performanceBonus =
      bonusActive && input.hadirDays > 0 && !input.hasFraudFlag && input.forgotClockOutDays === 0
        ? Math.round(input.rule.performanceBonusAmount)
        : 0;

    const lateDeduction = Math.round(input.lateEvents * input.rule.latePenaltyPerEvent);
    const absentDeduction = 0; // Already reflected via prorated hadirDays
    const bpjsDeduction = input.hadirDays > 0 ? Math.round(input.bpjsDeduction) : 0;

    const grossPay = basePay + mealAllowance + fixedAllowance + overtimePay + performanceBonus;
    const availableAfterStatutory = Math.max(0, grossPay - lateDeduction - absentDeduction - bpjsDeduction);
    const loanDeduction = Math.min(
      Math.max(0, input.loanMonthlyInstallment),
      Math.max(0, input.activeLoanBalance),
      availableAfterStatutory,
    );

    const netPay = Math.max(0, availableAfterStatutory - loanDeduction);

    return {
      basePay,
      mealAllowance,
      fixedAllowance,
      overtimePay,
      performanceBonus,
      lateDeduction,
      absentDeduction,
      loanDeduction,
      bpjsDeduction,
      grossPay,
      netPay,
    };
  }

  async getActiveWorkRule(siteId?: string | null): Promise<WorkRuleConfig> {
    const row = await this.db.queryOne<any>(
      `SELECT
         id,
         site_id AS "siteId",
         to_char(effective_date, 'YYYY-MM-DD') AS "effectiveDate",
         work_hours_per_day AS "workHoursPerDay",
         grace_minutes AS "graceMinutes",
         late_penalty_per_event AS "latePenaltyPerEvent",
         meal_allowance_per_day AS "mealAllowancePerDay",
         overtime_rate_per_hour AS "overtimeRatePerHour",
         performance_bonus_enabled AS "performanceBonusEnabled",
         performance_bonus_amount AS "performanceBonusAmount"
       FROM work_rules
       WHERE (site_id = $1 OR site_id IS NULL)
         AND effective_date <= CURRENT_DATE
       ORDER BY (site_id IS NOT NULL) DESC, effective_date DESC, created_at DESC
       LIMIT 1`,
      [siteId || null],
    );

    if (!row) {
      return {
        siteId: null,
        effectiveDate: getLocalDateStr(new Date(), DEFAULT_TIMEZONE),
        workHoursPerDay: 8,
        graceMinutes: 15,
        latePenaltyPerEvent: 25000,
        mealAllowancePerDay: 25000,
        overtimeRatePerHour: 25000,
        performanceBonusEnabled: false,
        performanceBonusAmount: 0,
      };
    }

    return {
      ...row,
      workHoursPerDay: Number(row.workHoursPerDay),
      graceMinutes: Number(row.graceMinutes),
      latePenaltyPerEvent: Number(row.latePenaltyPerEvent),
      mealAllowancePerDay: Number(row.mealAllowancePerDay),
      overtimeRatePerHour: Number(row.overtimeRatePerHour),
      performanceBonusAmount: Number(row.performanceBonusAmount),
    };
  }

  async saveWorkRule(actorId: string, dto: Partial<WorkRuleConfig>) {
    const effectiveDate = dto.effectiveDate || getLocalDateStr(new Date(), DEFAULT_TIMEZONE);
    const created = await this.db.queryOne<any>(
      `INSERT INTO work_rules (
         site_id, effective_date, work_hours_per_day, grace_minutes,
         late_penalty_per_event, meal_allowance_per_day, overtime_rate_per_hour,
         performance_bonus_enabled, performance_bonus_amount, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, effective_date AS "effectiveDate"`,
      [
        dto.siteId || null,
        effectiveDate,
        dto.workHoursPerDay ?? 8,
        dto.graceMinutes ?? 15,
        dto.latePenaltyPerEvent ?? 25000,
        dto.mealAllowancePerDay ?? 25000,
        dto.overtimeRatePerHour ?? 25000,
        dto.performanceBonusEnabled ?? false,
        dto.performanceBonusAmount ?? 0,
        actorId,
      ],
    );

    await this.auditService.recordImmutableLog({
      actorId,
      action: 'WORK_RULE_UPDATED',
      entity: 'work_rules',
      entityId: created?.id,
      after: dto,
      reason: `Effective ${effectiveDate}`,
    });

    return created;
  }

  async getPreflightCheck(month: number, year: number) {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const totalDays = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(totalDays).padStart(2, '0')}`;
    const todayStr = getLocalDateStr(new Date(), DEFAULT_TIMEZONE);

    const attRow = await this.db.queryOne<any>(
      `SELECT COUNT(*)::int AS cnt
       FROM attendances
       WHERE attendance_date >= $1 AND attendance_date <= $2
         AND status_type = 1 AND attendance_date < $3`,
      [startDate, endDate, todayStr],
    );

    const fraudRow = await this.db.queryOne<any>(
      `SELECT COUNT(*)::int AS cnt
       FROM patrol_logs
       WHERE scanned_at::date >= $1::date AND scanned_at::date <= $2::date
         AND jsonb_array_length(COALESCE(fraud_flags, '[]'::jsonb)) > 0`,
      [startDate, endDate],
    );

    const loanRow = await this.db.queryOne<any>(
      `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(remaining_balance), 0)::numeric AS total
       FROM employee_loans WHERE status = 'ACTIVE' AND remaining_balance > 0`,
    );

    const period = await this.db.queryOne<any>(
      `SELECT id, status, locked_at AS "lockedAt" FROM payroll_periods WHERE month = $1 AND year = $2`,
      [month, year],
    );

    return {
      month,
      year,
      periodStatus: period?.status || 'DRAFT',
      periodId: period?.id || null,
      lockedAt: period?.lockedAt || null,
      forgotClockOutCount: Number(attRow?.cnt || 0),
      fraudFlagCount: Number(fraudRow?.cnt || 0),
      activeLoansCount: Number(loanRow?.cnt || 0),
      activeLoansBalance: Number(loanRow?.total || 0),
    };
  }

  async calculateAndSaveDraft(actorId: string, month: number, year: number, usePerformanceBonus?: boolean) {
    const existingPeriod = await this.db.queryOne<any>(
      `SELECT id, status FROM payroll_periods WHERE month = $1 AND year = $2`,
      [month, year],
    );
    if (existingPeriod && existingPeriod.status !== 'DRAFT') {
      throw new ForbiddenException(`Periode ${month}/${year} sudah dikunci (${existingPeriod.status}) dan tidak dapat dihitung ulang.`);
    }

    const period =
      existingPeriod ||
      (await this.db.queryOne<any>(
        `INSERT INTO payroll_periods (month, year, status) VALUES ($1, $2, 'DRAFT') RETURNING id, status`,
        [month, year],
      ));

    const rule = await this.getActiveWorkRule(null);
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const totalDays = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, '0')}-${String(totalDays).padStart(2, '0')}`;
    const todayStr = getLocalDateStr(new Date(), DEFAULT_TIMEZONE);

    const users = await this.db.query<any>(
      `SELECT DISTINCT ON (u.id)
         u.id, u.full_name AS "fullName", u.division, u.role,
         COALESCE(u.gaji_pokok, 3000000) AS "gajiPokok",
         COALESCE(u.tunjangan, 500000) AS "tunjangan",
         COALESCE(u.potongan_bpjs, 150000) AS "potonganBpjs"
       FROM users u
       WHERE u.is_active = true
       ORDER BY u.id, u.full_name ASC`,
    );

    const attendances = await this.db.query<any>(
      `SELECT user_id AS "userId", to_char(attendance_date, 'YYYY-MM-DD') AS "date",
              status_type AS "statusType", COALESCE(overtime_minutes, 0) AS "overtimeMinutes",
              COALESCE(late_minutes, 0) AS "lateMinutes", COALESCE(approval_status, 'APPROVED') AS "approvalStatus"
       FROM attendances
       WHERE attendance_date >= $1 AND attendance_date <= $2`,
      [startDate, endDate],
    );

    const fraudUsers = await this.db.query<{ userId: string }>(
      `SELECT DISTINCT user_id AS "userId"
       FROM patrol_logs
       WHERE scanned_at::date >= $1::date AND scanned_at::date <= $2::date
         AND jsonb_array_length(COALESCE(fraud_flags, '[]'::jsonb)) > 0`,
      [startDate, endDate],
    );
    const fraudSet = new Set(fraudUsers.map((f) => f.userId));

    const activeLoans = await this.db.query<any>(
      `SELECT user_id AS "userId", SUM(remaining_balance)::numeric AS balance, SUM(monthly_installment)::numeric AS installment
       FROM employee_loans WHERE status = 'ACTIVE' AND remaining_balance > 0
       GROUP BY user_id`,
    );
    const loanMap = new Map(activeLoans.map((l) => [l.userId, l]));

    const attMap = new Map<string, any[]>();
    for (const a of attendances) {
      if (!attMap.has(a.userId)) attMap.set(a.userId, []);
      attMap.get(a.userId)!.push(a);
    }

    const items: any[] = [];
    for (const u of users) {
      const records = attMap.get(u.id) || [];
      let hadirDays = 0;
      let lateEvents = 0;
      let absentDays = 0;
      let forgotClockOutDays = 0;
      let overtimeHours = 0;

      for (const r of records) {
        if (r.statusType === 2 || (r.statusType === 1 && r.date >= todayStr)) {
          hadirDays++;
          overtimeHours += Number(r.overtimeMinutes || 0) / 60;
          if (Number(r.lateMinutes || 0) > rule.graceMinutes) {
            lateEvents++;
          }
        } else if (r.statusType === 1 && r.date < todayStr) {
          forgotClockOutDays++;
        } else if (r.statusType === 3 && r.approvalStatus === 'REJECTED') {
          absentDays++;
        }
      }

      const loan = loanMap.get(u.id);
      const calc = this.computeEmployeePayrollItem({
        gajiPokok: Number(u.gajiPokok),
        fixedAllowance: Number(u.tunjangan),
        bpjsDeduction: Number(u.potonganBpjs),
        hadirDays,
        lateEvents,
        absentDays,
        forgotClockOutDays,
        overtimeHours,
        hasFraudFlag: fraudSet.has(u.id),
        activeLoanBalance: Number(loan?.balance || 0),
        loanMonthlyInstallment: Number(loan?.installment || 0),
        rule,
        usePerformanceBonus,
      });

      const saved = await this.db.queryOne<any>(
        `INSERT INTO payroll_items (
           period_id, user_id, hadir_days, late_events, absent_days, forgot_clock_out_days,
           overtime_hours, base_pay, meal_allowance, fixed_allowance, overtime_pay,
           performance_bonus, late_deduction, absent_deduction, loan_deduction, bpjs_deduction,
           net_pay, snapshot_rules_json
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (period_id, user_id) DO UPDATE SET
           hadir_days = EXCLUDED.hadir_days,
           late_events = EXCLUDED.late_events,
           absent_days = EXCLUDED.absent_days,
           forgot_clock_out_days = EXCLUDED.forgot_clock_out_days,
           overtime_hours = EXCLUDED.overtime_hours,
           base_pay = EXCLUDED.base_pay,
           meal_allowance = EXCLUDED.meal_allowance,
           fixed_allowance = EXCLUDED.fixed_allowance,
           overtime_pay = EXCLUDED.overtime_pay,
           performance_bonus = EXCLUDED.performance_bonus,
           late_deduction = EXCLUDED.late_deduction,
           absent_deduction = EXCLUDED.absent_deduction,
           loan_deduction = EXCLUDED.loan_deduction,
           bpjs_deduction = EXCLUDED.bpjs_deduction,
           net_pay = EXCLUDED.net_pay,
           snapshot_rules_json = EXCLUDED.snapshot_rules_json
         RETURNING id, user_id AS "userId", net_pay AS "netPay"`,
        [
          period.id,
          u.id,
          hadirDays,
          lateEvents,
          absentDays,
          forgotClockOutDays,
          Math.round(overtimeHours * 100) / 100,
          calc.basePay,
          calc.mealAllowance,
          calc.fixedAllowance,
          calc.overtimePay,
          calc.performanceBonus,
          calc.lateDeduction,
          calc.absentDeduction,
          calc.loanDeduction,
          calc.bpjsDeduction,
          calc.netPay,
          JSON.stringify(rule),
        ],
      );

      items.push({ ...saved, fullName: u.fullName, division: u.division, hadirDays, lateEvents, ...calc });
    }

    await this.auditService.recordImmutableLog({
      actorId,
      action: 'PAYROLL_CALCULATED',
      entity: 'payroll_periods',
      entityId: period.id,
      after: { month, year, employeeCount: items.length },
    });

    return { periodId: period.id, month, year, status: 'DRAFT', items };
  }

  async lockPeriod(actorId: string, periodId: string) {
    const period = await this.db.queryOne<any>(`SELECT * FROM payroll_periods WHERE id = $1`, [periodId]);
    if (!period) throw new NotFoundException('Periode payroll tidak ditemukan');
    if (period.status !== 'DRAFT') {
      throw new BadRequestException(`Periode sudah berstatus ${period.status}`);
    }

    const items = await this.db.query<any>(
      `SELECT user_id AS "userId", loan_deduction AS "loanDeduction" FROM payroll_items WHERE period_id = $1 AND loan_deduction > 0`,
      [periodId],
    );

    for (const item of items) {
      let remainingToDeduct = Number(item.loanDeduction);
      const loans = await this.db.query<any>(
        `SELECT id, remaining_balance AS "remainingBalance" FROM employee_loans WHERE user_id = $1 AND status = 'ACTIVE' ORDER BY created_at ASC`,
        [item.userId],
      );
      for (const loan of loans) {
        if (remainingToDeduct <= 0) break;
        const bal = Number(loan.remainingBalance);
        const pay = Math.min(bal, remainingToDeduct);
        const newBal = bal - pay;
        await this.db.query(
          `UPDATE employee_loans SET remaining_balance = $2, status = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [loan.id, newBal, newBal <= 0 ? 'PAID_OFF' : 'ACTIVE'],
        );
        await this.db.query(
          `INSERT INTO loan_installments (loan_id, period_id, amount) VALUES ($1, $2, $3)`,
          [loan.id, periodId, pay],
        );
        remainingToDeduct -= pay;
      }
    }

    await this.db.query(
      `UPDATE payroll_periods SET status = 'LOCKED', locked_by = $2, locked_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [periodId, actorId],
    );

    await this.auditService.recordImmutableLog({
      actorId,
      action: 'PAYROLL_PERIOD_LOCKED',
      entity: 'payroll_periods',
      entityId: periodId,
      before: { status: 'DRAFT' },
      after: { status: 'LOCKED', deductedLoanUsers: items.length },
    });

    return { id: periodId, status: 'LOCKED' };
  }

  async getLoans() {
    return this.db.query(
      `SELECT l.id, l.user_id AS "userId", u.full_name AS "fullName", u.division,
              l.principal_amount AS "principalAmount", l.remaining_balance AS "remainingBalance",
              l.monthly_installment AS "monthlyInstallment", l.notes, l.status, l.created_at AS "createdAt"
       FROM employee_loans l
       JOIN users u ON u.id = l.user_id
       ORDER BY l.created_at DESC`,
    );
  }

  async createLoan(actorId: string, dto: { userId: string; principalAmount: number; monthlyInstallment: number; notes?: string }) {
    if (!dto.userId || dto.principalAmount <= 0 || dto.monthlyInstallment <= 0) {
      throw new BadRequestException('Nominal pinjaman dan cicilan harus lebih besar dari 0');
    }
    const created = await this.db.queryOne<any>(
      `INSERT INTO employee_loans (user_id, principal_amount, remaining_balance, monthly_installment, notes, created_by)
       VALUES ($1, $2, $2, $3, $4, $5)
       RETURNING id, user_id AS "userId", principal_amount AS "principalAmount", remaining_balance AS "remainingBalance", monthly_installment AS "monthlyInstallment", status`,
      [dto.userId, dto.principalAmount, dto.monthlyInstallment, dto.notes || null, actorId],
    );

    await this.auditService.recordImmutableLog({
      actorId,
      action: 'LOAN_CREATED',
      entity: 'employee_loans',
      entityId: created?.id,
      after: created,
      reason: dto.notes || 'Kasbon karyawan baru',
    });
    return created;
  }
}
