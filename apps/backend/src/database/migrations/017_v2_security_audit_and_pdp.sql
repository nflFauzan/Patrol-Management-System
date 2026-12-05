-- ============================================================================
-- Migration 017: v2.0 Security Hardening, UU PDP Consent & Immutable Audit Trail
-- ============================================================================

-- 1. UU PDP No. 27/2022 Privacy Consent on users
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS privacy_consent_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS privacy_policy_version VARCHAR(30);

-- 2. Immutable Audit Trail table (append-only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity VARCHAR(80) NOT NULL,
  entity_id VARCHAR(120),
  before_json JSONB,
  after_json JSONB,
  reason TEXT,
  ip_address VARCHAR(64),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);

-- Enforce immutability at DB level (reject UPDATE and DELETE on audit_logs)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

-- 3. RBAC Hardening: Seed AUDIT:VIEW & revoke SOS:RESOLVE from field roles
INSERT INTO permissions (code, name, category, description)
VALUES ('AUDIT:VIEW', 'Lihat Audit Log', 'SISTEM', 'Melihat riwayat perubahan sensitif sistem (append-only)')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'AUDIT:VIEW'
WHERE r.code IN ('ADMIN_SUPER', 'HRD_PAYROLL')
ON CONFLICT DO NOTHING;

DELETE FROM role_permissions rp
USING roles r, permissions p
WHERE rp.role_id = r.id
  AND rp.permission_id = p.id
  AND r.code IN ('SECURITY_OFFICER', 'CLEANER', 'DRIVER', 'STAFF')
  AND p.code = 'SOS:RESOLVE';
