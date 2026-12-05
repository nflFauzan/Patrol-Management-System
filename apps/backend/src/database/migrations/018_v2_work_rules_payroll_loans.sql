-- ============================================================================
-- Migration 018: v2.0 Work Rules (Effective Date), Payroll Period Lock & Kasbon
-- ============================================================================

-- 1. Configurable Work & Payroll Rules with Effective Date
CREATE TABLE IF NOT EXISTS work_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID REFERENCES sites(id) ON DELETE CASCADE, -- NULL = global rule
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  work_hours_per_day NUMERIC(5,2) NOT NULL DEFAULT 8.00,
  grace_minutes INT NOT NULL DEFAULT 15,
  late_penalty_per_event NUMERIC(12,2) NOT NULL DEFAULT 25000,
  meal_allowance_per_day NUMERIC(12,2) NOT NULL DEFAULT 25000,
  overtime_rate_per_hour NUMERIC(12,2) NOT NULL DEFAULT 25000,
  performance_bonus_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  performance_bonus_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_work_rules_effective ON work_rules(site_id, effective_date DESC);

-- 2. Monthly Payroll Periods (Period Lock)
CREATE TABLE IF NOT EXISTS payroll_periods (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INT NOT NULL CHECK (year >= 2024),
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'LOCKED', 'PAID')),
  locked_by UUID REFERENCES users(id) ON DELETE SET NULL,
  locked_at TIMESTAMP WITH TIME ZONE,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (month, year)
);

-- 3. Payroll Items (Immutable Snapshot per Employee per Period)
CREATE TABLE IF NOT EXISTS payroll_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  period_id UUID NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hadir_days INT NOT NULL DEFAULT 0,
  late_events INT NOT NULL DEFAULT 0,
  absent_days INT NOT NULL DEFAULT 0,
  forgot_clock_out_days INT NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(8,2) NOT NULL DEFAULT 0,
  base_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  meal_allowance NUMERIC(14,2) NOT NULL DEFAULT 0,
  fixed_allowance NUMERIC(14,2) NOT NULL DEFAULT 0,
  overtime_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  performance_bonus NUMERIC(14,2) NOT NULL DEFAULT 0,
  late_deduction NUMERIC(14,2) NOT NULL DEFAULT 0,
  absent_deduction NUMERIC(14,2) NOT NULL DEFAULT 0,
  loan_deduction NUMERIC(14,2) NOT NULL DEFAULT 0,
  bpjs_deduction NUMERIC(14,2) NOT NULL DEFAULT 0,
  net_pay NUMERIC(14,2) NOT NULL DEFAULT 0,
  snapshot_rules_json JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (period_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_payroll_items_period ON payroll_items(period_id);

-- 4. Employee Loans (Kasbon / Piutang Karyawan)
CREATE TABLE IF NOT EXISTS employee_loans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  principal_amount NUMERIC(14,2) NOT NULL CHECK (principal_amount > 0),
  remaining_balance NUMERIC(14,2) NOT NULL CHECK (remaining_balance >= 0),
  monthly_installment NUMERIC(14,2) NOT NULL CHECK (monthly_installment > 0),
  notes TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAID_OFF', 'CANCELLED')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS loan_installments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loan_id UUID NOT NULL REFERENCES employee_loans(id) ON DELETE CASCADE,
  period_id UUID REFERENCES payroll_periods(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  paid_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_employee_loans_user ON employee_loans(user_id, status);
