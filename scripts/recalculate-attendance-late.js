#!/usr/bin/env node
/**
 * SOP-06: Idempotent Historical Attendance Late Recalculation Script
 * Recalculates shift_name, is_late, and late_minutes in Asia/Jakarta (WIB)
 * for historical records created before commit 9568606.
 *
 * Usage:
 *   node scripts/recalculate-attendance-late.js --dry-run   (default)
 *   node scripts/recalculate-attendance-late.js --apply
 */

const { Pool } = require('pg');
require('dotenv').config();

const DEFAULT_TIMEZONE = 'Asia/Jakarta';
const GRACE_PERIOD_MINUTES = 15;

function getPartsMap(date, timeZone = DEFAULT_TIMEZONE) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return map;
}

function getLocalDateStr(date) {
  const p = getPartsMap(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function getLocalHour(date) {
  return Number(getPartsMap(date).hour) % 24;
}

function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

function buildZonedInstant(dateStr, timeStr, timeZone = DEFAULT_TIMEZONE) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(':').map(Number);
  const utcGuessMs = Date.UTC(y, m - 1, d, hh, mm, ss);
  const p = getPartsMap(new Date(utcGuessMs), timeZone);
  const renderedMs = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour) % 24,
    Number(p.minute),
    Number(p.second),
  );
  return new Date(utcGuessMs - (renderedMs - utcGuessMs));
}

function resolveShift(row, clockInDate) {
  const def = String(row.default_shift || 'AUTO').toUpperCase();
  if (def === 'CHIEF' || String(row.security_rank || '').toUpperCase() === 'CHIEF' || String(row.role || '').toUpperCase() === 'CHIEF') {
    return { shiftName: 'Shift Chief', startTime: row.shift_chief_in || row.shift_pagi_in || '07:00:00' };
  }
  if (def === 'STAFF' || (def === 'AUTO' && String(row.division || '').toUpperCase() === 'STAFF')) {
    return { shiftName: 'Shift Staff (08:00 - 17:00)', startTime: row.shift_staff_in || '08:00:00' };
  }
  if (def === 'PAGI') return { shiftName: 'Shift Pagi (07:00 - 15:00)', startTime: row.shift_pagi_in || '07:00:00' };
  if (def === 'SIANG') return { shiftName: 'Shift Siang (15:00 - 23:00)', startTime: row.shift_siang_in || '15:00:00' };
  if (def === 'MALAM') return { shiftName: 'Shift Malam (23:00 - 07:00)', startTime: row.shift_malam_in || '23:00:00' };

  const wibHour = getLocalHour(clockInDate);
  if (wibHour >= 13 && wibHour < 20) {
    return { shiftName: 'Shift Siang (15:00 - 23:00)', startTime: row.shift_siang_in || '15:00:00' };
  }
  if (wibHour >= 20 || wibHour < 4) {
    return { shiftName: 'Shift Malam (23:00 - 07:00)', startTime: row.shift_malam_in || '23:00:00' };
  }
  return { shiftName: 'Shift Pagi (07:00 - 15:00)', startTime: row.shift_pagi_in || '07:00:00' };
}

function calcLateMinutes(clockInDate, startTimeStr, shiftName) {
  const dateStr = getLocalDateStr(clockInDate);
  const hour = getLocalHour(clockInDate);
  const [startH] = startTimeStr.split(':').map(Number);
  const isNight = shiftName.toLowerCase().includes('malam') || startH >= 20;
  const anchor = isNight && hour < 4 ? shiftDateStr(dateStr, -1) : dateStr;
  const shiftStart = buildZonedInstant(anchor, startTimeStr);
  const diffMins = Math.floor((clockInDate.getTime() - shiftStart.getTime()) / 60000);
  return diffMins > GRACE_PERIOD_MINUTES ? diffMins - GRACE_PERIOD_MINUTES : 0;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'patrol_management',
  });

  try {
    const { rows } = await pool.query(`
      SELECT a.id, a.clock_in_at, a.shift_name, a.is_late, a.late_minutes,
             u.full_name, u.division, u.role, u.security_rank,
             COALESCE(u.default_shift, 'AUTO') AS default_shift,
             s.shift_pagi_in, s.shift_siang_in, s.shift_malam_in, s.shift_staff_in, s.shift_chief_in
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE a.clock_in_at IS NOT NULL AND a.status_type IN (1, 2)
      ORDER BY a.clock_in_at ASC
    `);

    let changes = 0;
    for (const r of rows) {
      const clockIn = new Date(r.clock_in_at);
      const { shiftName, startTime } = resolveShift(r, clockIn);
      const newLate = calcLateMinutes(clockIn, startTime, shiftName);
      const newIsLate = newLate > 0;

      if (r.shift_name !== shiftName || Boolean(r.is_late) !== newIsLate || Number(r.late_minutes || 0) !== newLate) {
        changes++;
        console.log(
          `[DIFF] ${r.id} (${r.full_name}): shift "${r.shift_name}" -> "${shiftName}", late ${r.late_minutes}m -> ${newLate}m`,
        );
        if (apply) {
          await pool.query(
            `UPDATE attendances SET shift_name = $2, is_late = $3, late_minutes = $4 WHERE id = $1`,
            [r.id, shiftName, newIsLate, newLate],
          );
        }
      }
    }

    console.log(apply ? `Applied ${changes} updates.` : `Dry-run complete. ${changes} rows would be updated. Run with --apply to persist.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
