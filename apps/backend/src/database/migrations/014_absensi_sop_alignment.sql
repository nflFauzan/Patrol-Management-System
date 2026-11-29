-- Migration 014: Absensi SOP Alignment (Shift Roster, Early Departure, Payroll Late Policy & Supervisor Correction)
-- Idempotent migration safe for PostgreSQL 15+ / 17

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS default_shift VARCHAR(20) DEFAULT 'AUTO',
  ADD COLUMN IF NOT EXISTS potongan_terlambat_per_menit NUMERIC(12,2) DEFAULT 0;

ALTER TABLE attendances
  ADD COLUMN IF NOT EXISTS early_departure_minutes INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) DEFAULT 'APPROVED',
  ADD COLUMN IF NOT EXISTS corrected_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS correction_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_attendances_approval_status ON attendances(approval_status);
