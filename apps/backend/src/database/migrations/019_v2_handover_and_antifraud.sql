-- ============================================================================
-- Migration 019: v2.0 Shift Handover (All Divisions) & Opsi A Anti-Fraud QR
-- ============================================================================

-- 1. Extend shift_handovers for all divisions, checklist, open issues & dual sign-off
ALTER TABLE shift_handovers
  ADD COLUMN IF NOT EXISTS division VARCHAR(30) DEFAULT 'SECURITY',
  ADD COLUMN IF NOT EXISTS checklist_json JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS open_issues_json JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS accepted_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'PENDING_ACCEPTANCE';

CREATE INDEX IF NOT EXISTS idx_shift_handovers_site_status ON shift_handovers(site_id, status, handover_time DESC);

-- 2. Extend patrol_logs for Opsi A Anti-Fraud QR & Offline Idempotency
ALTER TABLE patrol_logs
  ADD COLUMN IF NOT EXISTS context_photo_key TEXT,
  ADD COLUMN IF NOT EXISTS challenge_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS travel_velocity_mps NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS fraud_flags JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100);

CREATE UNIQUE INDEX IF NOT EXISTS idx_patrol_logs_idempotency
  ON patrol_logs(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
