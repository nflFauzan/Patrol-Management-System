-- Migration 016: Add SOP fields for Area & Site management
ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS city VARCHAR(100) DEFAULT 'Indonesia',
  ADD COLUMN IF NOT EXISTS facility_type VARCHAR(50) DEFAULT 'Kantor',
  ADD COLUMN IF NOT EXISTS pic_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS pic_phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS operational_hours VARCHAR(100);
