/**
 * Shared timezone-safe date & time utilities.
 * Always formats and resolves wall-clock dates/times in the target IANA timezone
 * (defaulting to 'Asia/Jakarta' / WIB, UTC+7) regardless of host/server TZ.
 */

export const DEFAULT_TIMEZONE = 'Asia/Jakarta';

const ID_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ID_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
const EN_SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getPartsMap(date: Date, timeZone: string): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = p.value;
    }
  }
  return map;
}

/**
 * Returns YYYY-MM-DD in the given timezone.
 */
export function getLocalDateStr(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = getPartsMap(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Returns YYYY-MM in the given timezone.
 */
export function getLocalMonthStr(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = getPartsMap(date, timeZone);
  return `${parts.year}-${parts.month}`;
}

/**
 * Returns 0-23 hour in the given timezone.
 */
export function getLocalHour(date: Date, timeZone: string = DEFAULT_TIMEZONE): number {
  const parts = getPartsMap(date, timeZone);
  return Number(parts.hour) % 24;
}

/**
 * Shifts a YYYY-MM-DD calendar date string by deltaDays without host TZ dependency.
 */
export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

/**
 * Resolves a wall-clock date ('YYYY-MM-DD') and time ('HH:mm[:ss]') in `timeZone`
 * into an exact UTC Date instant, independent of Node.js process.env.TZ.
 */
export function buildZonedInstant(
  dateStr: string,
  timeStr: string,
  timeZone: string = DEFAULT_TIMEZONE,
): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh = 0, mm = 0, ss = 0] = timeStr.split(':').map(Number);

  // Initial UTC guess for the wall-clock components
  const utcGuessMs = Date.UTC(y, m - 1, d, hh, mm, ss);
  const guessDate = new Date(utcGuessMs);

  // Determine how the target timezone renders utcGuessMs
  const p = getPartsMap(guessDate, timeZone);
  const zonedHour = Number(p.hour) % 24;
  const renderedAsUtcMs = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    zonedHour,
    Number(p.minute),
    Number(p.second),
  );

  // Offset = rendered - guess; subtract offset to get exact UTC instant for target wall-clock
  const offsetMs = renderedAsUtcMs - utcGuessMs;
  return new Date(utcGuessMs - offsetMs);
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * Formats a Date as Indonesian short date, e.g. "Minggu, 29 Nov 2026" in `timeZone`.
 */
export function formatIndonesianDate(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
  useEnglishShortMonth: boolean = true,
): string {
  const p = getPartsMap(date, timeZone);
  const dayIdx = WEEKDAY_INDEX[p.weekday] ?? 0;
  const monthIdx = Math.max(0, Math.min(11, Number(p.month) - 1));
  const dayNum = Number(p.day);
  const monthArr = useEnglishShortMonth ? EN_SHORT_MONTHS : ID_MONTHS;
  return `${ID_DAYS[dayIdx]}, ${dayNum} ${monthArr[monthIdx]} ${p.year}`;
}

/**
 * Formats a Date as HH:mm:ss or HH:mm in `timeZone`.
 */
export function formatLocalTime(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE,
  includeSeconds: boolean = true,
): string {
  const p = getPartsMap(date, timeZone);
  const hh = String(Number(p.hour) % 24).padStart(2, '0');
  return includeSeconds ? `${hh}:${p.minute}:${p.second}` : `${hh}:${p.minute}`;
}
