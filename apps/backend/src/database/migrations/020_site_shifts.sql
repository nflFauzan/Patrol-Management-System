-- Migration 020: Dynamic Role-Based Site Shifts
CREATE TABLE IF NOT EXISTS site_shifts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  site_id UUID NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  target_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_site_shifts_site_id ON site_shifts(site_id, sort_order);

-- Backfill 3 default shifts for existing sites that do not have dynamic shifts yet
INSERT INTO site_shifts (site_id, name, start_time, end_time, target_roles, sort_order)
SELECT s.id, v.name, v.start_time, v.end_time, '[]'::jsonb, v.sort_order
FROM sites s
CROSS JOIN LATERAL (
  VALUES
    ('Shift Pagi', COALESCE(s.shift_pagi_in, '07:00:00'::time), COALESCE(s.shift_pagi_out, '15:00:00'::time), 0),
    ('Shift Siang', COALESCE(s.shift_siang_in, '15:00:00'::time), COALESCE(s.shift_siang_out, '23:00:00'::time), 1),
    ('Shift Malam', COALESCE(s.shift_malam_in, '23:00:00'::time), COALESCE(s.shift_malam_out, '07:00:00'::time), 2)
) AS v(name, start_time, end_time, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM site_shifts ss WHERE ss.site_id = s.id
);
