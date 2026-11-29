import {
  DEFAULT_TIMEZONE,
  getLocalDateStr,
  getLocalMonthStr,
  getLocalHour,
  shiftDateStr,
  buildZonedInstant,
  formatIndonesianDate,
  formatLocalTime,
} from './timezone.util';

describe('timezone.util (Asia/Jakarta Host-Independent Timezone Helpers)', () => {
  it('converts UTC instant 2026-11-29T05:58:00.916Z (Akmal case) to 12:58:00 WIB', () => {
    const akmalInstant = new Date('2026-11-29T05:58:00.916Z');
    expect(getLocalDateStr(akmalInstant, DEFAULT_TIMEZONE)).toBe('2026-11-29');
    expect(getLocalMonthStr(akmalInstant, DEFAULT_TIMEZONE)).toBe('2026-11');
    expect(getLocalHour(akmalInstant, DEFAULT_TIMEZONE)).toBe(12);
    expect(formatLocalTime(akmalInstant, DEFAULT_TIMEZONE, true)).toBe('12:58:00');
    expect(formatLocalTime(akmalInstant, DEFAULT_TIMEZONE, false)).toBe('12:58');
    expect(formatIndonesianDate(akmalInstant, DEFAULT_TIMEZONE, true)).toBe('Minggu, 29 Nov 2026');
  });

  it('handles 00:30 WIB (17:30Z previous UTC day) without shifting business date backward', () => {
    const earlyMorningWib = new Date('2026-11-28T17:30:00.000Z'); // 2026-11-29 00:30 WIB
    expect(getLocalDateStr(earlyMorningWib, DEFAULT_TIMEZONE)).toBe('2026-11-29');
    expect(getLocalHour(earlyMorningWib, DEFAULT_TIMEZONE)).toBe(0);
    expect(formatLocalTime(earlyMorningWib, DEFAULT_TIMEZONE, true)).toBe('00:30:00');
  });

  it('shifts calendar date strings accurately across month boundaries', () => {
    expect(shiftDateStr('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDateStr('2026-11-30', 1)).toBe('2026-12-01');
  });

  it('builds exact UTC instant from WIB wall-clock date and time', () => {
    const instant = buildZonedInstant('2026-11-29', '07:00:00', DEFAULT_TIMEZONE);
    expect(instant.toISOString()).toBe('2026-11-29T00:00:00.000Z');

    const nightShiftStart = buildZonedInstant('2026-11-28', '23:00:00', DEFAULT_TIMEZONE);
    expect(nightShiftStart.toISOString()).toBe('2026-11-28T16:00:00.000Z');
  });
});
