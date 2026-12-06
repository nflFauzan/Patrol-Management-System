const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  const pool = databaseUrl
    ? new Pool({
        connectionString: databaseUrl,
        ssl: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'false' ? { rejectUnauthorized: false } : undefined,
      })
    : new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'patrol_admin',
        password: process.env.DB_PASSWORD || 'patrol_secret_2026',
        database: process.env.DB_NAME || 'patrol_management',
      });

  const migrationsDir = path.join(__dirname, '..', 'apps', 'backend', 'src', 'database', 'migrations');
  const files = [
    '017_v2_security_audit_and_pdp.sql',
    '018_v2_work_rules_payroll_loans.sql',
    '019_v2_handover_and_antifraud.sql',
    '020_site_shifts.sql',
  ];

  const client = await pool.connect();
  try {
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`Applying ${file}...`);
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
      console.log(`OK: ${file}`);
    }
    console.log('All v2 migrations applied successfully.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
