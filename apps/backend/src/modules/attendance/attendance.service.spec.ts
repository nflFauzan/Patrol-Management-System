import { AttendanceService } from './attendance.service';
import { DatabaseService } from '../../database/database.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AttendanceStatus } from '@patrol/types';

describe('AttendanceService (HRIS Attendance & Shift Engine)', () => {
  let service: AttendanceService;
  let dbMock: Partial<DatabaseService>;

  beforeEach(() => {
    dbMock = {
      queryOne: jest.fn(),
      query: jest.fn(),
      checkSiteGeofence: jest.fn(),
    };

    service = new AttendanceService(dbMock as any);
  });

  describe('Geofence & Clock-In Business Logic', () => {
    it('TC-ATT-01: should successfully clock in within geofence radius', async () => {
      // 1. getTodayStatus returns null
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(null)
        // 2. user query
        .mockResolvedValueOnce({ full_name: 'Ahmad Fauzi', division: 'SECURITY' })
        // 3. site query
        .mockResolvedValueOnce({
          name: 'Head Office Sudirman',
          shift_pagi_in: '07:00:00',
          geofence_radius_meters: 100,
        })
        // 4. insert into attendances returning row
        .mockResolvedValueOnce({
          id: 'att-01',
          userId: 'user-01',
          siteId: 'site-01',
          date: '2026-10-12',
          statusType: 1,
          shiftName: 'Shift Pagi (07:00 - 15:00)',
          clockInTime: '2026-10-12T06:55:00Z',
          clockInLatitude: -6.2215,
          clockInLongitude: 106.8055,
          clockInDistanceMeters: 35,
          isLate: false,
          lateMinutes: 0,
        });

      (dbMock.checkSiteGeofence as jest.Mock).mockResolvedValueOnce({
        isWithin: true,
        distanceMeters: 35,
        siteName: 'Head Office Sudirman',
        geofenceRadiusMeters: 100,
      });

      const result = await service.clockIn('user-01', {
        siteId: 'site-01',
        latitude: -6.2215,
        longitude: 106.8055,
      });

      expect(result).toBeDefined();
      expect(result.clockInWithinGeofence).toBe(true);
      expect(result.lateMinutes).toBe(0);
      expect(result.status).toBe(AttendanceStatus.IN);
      expect(dbMock.checkSiteGeofence).toHaveBeenCalledWith('site-01', -6.2215, 106.8055);
    });

    it('TC-ATT-02: should flag clock-in when outside geofence radius', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ full_name: 'Ahmad Fauzi', division: 'SECURITY' })
        .mockResolvedValueOnce({
          name: 'Head Office Sudirman',
          shift_pagi_in: '07:00:00',
          geofence_radius_meters: 100,
        })
        .mockResolvedValueOnce({
          id: 'att-02',
          userId: 'user-01',
          siteId: 'site-01',
          date: '2026-10-12',
          statusType: 1,
          shiftName: 'Shift Pagi (07:00 - 15:00)',
          clockInTime: '2026-10-12T06:55:00Z',
          clockInLatitude: -6.2300,
          clockInLongitude: 106.8100,
          clockInDistanceMeters: 250, // > 100m
          isLate: false,
          lateMinutes: 0,
        });

      (dbMock.checkSiteGeofence as jest.Mock).mockResolvedValueOnce({
        isWithin: false,
        distanceMeters: 250,
        siteName: 'Head Office Sudirman',
        geofenceRadiusMeters: 100,
      });

      const result = await service.clockIn('user-01', {
        siteId: 'site-01',
        latitude: -6.2300,
        longitude: 106.8100,
      });

      expect(result.clockInWithinGeofence).toBe(false);
      expect(result.clockInDistanceMeters).toBe(250);
    });

    it('should reject duplicate clock-in on the same day', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-existing',
        userId: 'user-01',
        siteId: 'site-01',
        date: '2026-10-12',
        statusType: 1,
        clockInTime: '2026-10-12T06:55:00Z',
      });

      await expect(
        service.clockIn('user-01', {
          siteId: 'site-01',
          latitude: -6.2215,
          longitude: 106.8055,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('HRIS Calculation Formulas (Late & Overtime Math)', () => {
    it('TC-ATT-03: should calculate 0 late minutes when arriving within grace period (15 mins)', () => {
      const checkInTime = new Date('2026-10-12T07:12:00+07:00'); // 12 minutes after 07:00 WIB
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(0);
    });

    it('TC-ATT-04: should calculate late minutes exceeding grace period (35 mins late - 15 = 20 mins)', () => {
      const checkInTime = new Date('2026-10-12T07:35:00+07:00'); // 35 minutes after 07:00 WIB
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(20);
    });

    it('TC-ATT-05: should calculate standard 8 hours without overtime', () => {
      const clockIn = new Date('2026-10-12T07:00:00');
      const clockOut = new Date('2026-10-12T15:00:00'); // Exactly 8 hours (480 mins)
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);

      expect(durationMinutes).toBe(480);
      expect(overtimeMinutes).toBe(0);
    });

    it('TC-ATT-06: should calculate overtime when shift exceeds 8 hours (10.5 hours -> 2.5 hours OT)', () => {
      const clockIn = new Date('2026-10-12T07:00:00');
      const clockOut = new Date('2026-10-12T17:30:00'); // 10.5 hours (630 mins)
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);

      expect(durationMinutes).toBe(630);
      expect(overtimeMinutes).toBe(150); // 150 minutes = 2.5 hours
    });

    it('TC-ATT-07: should correctly calculate night shift crossing midnight (23:00 to 07:00)', () => {
      const clockIn = new Date('2026-10-12T23:00:00');
      const clockOut = new Date('2026-10-13T07:00:00'); // Next day 07:00 (8 hours)
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);

      expect(durationMinutes).toBe(480);
      expect(overtimeMinutes).toBe(0);
    });
  });

  describe('TC-ATT-11: Clock-in duplicate & Clock-out without clock-in', () => {
    it('TC-ATT-11a: should throw BadRequestException when already clocked in today', async () => {
      // getTodayStatus returns existing record with clockInTime set
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-existing',
        userId: 'user-01',
        siteId: 'site-01',
        date: '2026-10-12',
        statusType: 1,
        clockInTime: '2026-10-12T06:55:00Z',
        clockInLatitude: -6.2215,
        clockInLongitude: 106.8055,
        clockInDistanceMeters: 35,
        isLate: false,
        lateMinutes: 0,
        geofenceRadiusMeters: 100,
        division: 'SECURITY',
      });

      await expect(
        service.clockIn('user-01', {
          siteId: 'site-01',
          latitude: -6.2215,
          longitude: 106.8055,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('TC-ATT-11b: should throw NotFoundException when clocking out without prior clock-in record', async () => {
      // The clockOut method queries attendance by attendanceId + userId → null means not found
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(
        service.clockOut('user-01', {
          attendanceId: 'non-existent-att-id',
          latitude: -6.2215,
          longitude: 106.8055,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('TC-ATT-12: calculateWorkingHours edge cases', () => {
    it('TC-ATT-12a: standard 8-hour shift returns 480 minutes, 0 overtime', () => {
      const clockIn = new Date('2026-10-12T07:00:00');
      const clockOut = new Date('2026-10-12T15:00:00');
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);
      expect(durationMinutes).toBe(480);
      expect(overtimeMinutes).toBe(0);
    });

    it('TC-ATT-12b: 10-hour shift yields 600 minutes total and 120 minutes overtime', () => {
      const clockIn = new Date('2026-10-12T07:00:00');
      const clockOut = new Date('2026-10-12T17:00:00');
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);
      expect(durationMinutes).toBe(600);
      expect(overtimeMinutes).toBe(120);
    });

    it('TC-ATT-12c: night shift crossing midnight (23:00 → 07:00) = 480 minutes, NOT negative', () => {
      const clockIn = new Date('2026-10-12T23:00:00');
      const clockOut = new Date('2026-10-13T07:00:00');
      const { durationMinutes, overtimeMinutes } = service.calculateWorkingHours(clockIn, clockOut);
      expect(durationMinutes).toBe(480);
      expect(overtimeMinutes).toBe(0);
    });
  });

  describe('TC-ATT-13: calculateLateMinutes grace period boundary', () => {
    it('TC-ATT-13a: arriving exactly at grace period boundary (15 mins) → 0 late minutes', () => {
      const checkInTime = new Date('2026-10-12T07:15:00+07:00'); // exactly 15 mins late WIB
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(0);
    });

    it('TC-ATT-13b: arriving 1 minute within grace period (14 mins late) → 0 late minutes', () => {
      const checkInTime = new Date('2026-10-12T07:14:00+07:00');
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(0);
    });

    it('TC-ATT-13c: arriving 30 minutes late (> 15 grace) → 15 charged late minutes', () => {
      const checkInTime = new Date('2026-10-12T07:30:00+07:00');
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(15);
    });

    it('TC-ATT-13d: arriving on time → 0 late minutes', () => {
      const checkInTime = new Date('2026-10-12T07:00:00+07:00');
      const lateMins = service.calculateLateMinutes(checkInTime, '07:00:00', 15);
      expect(lateMins).toBe(0);
    });
  });

  describe('Server-side Presensi & Detail (100% Parity patroli.site)', () => {
    it('TC-ATT-08: should retrieve formatted attendance records with Indonesian date and late status', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({ total: '1' });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        {
          id: 'att-2034',
          userId: 'usr-1',
          siteId: 'site-1',
          siteName: 'site proyek demo',
          personilName: 'budi satpam test',
          division: 'Security',
          userAvatar: null,
          date: '2026-10-17',
          clockInTime: '2026-10-17T00:46:13Z',
          clockInLatitude: -6.562719,
          clockInLongitude: 106.856125,
          clockInPhotoUrl: 'foto/6acbcdd59a172.jpg',
          clockInDistanceMeters: 45,
          isLate: false,
          lateMinutes: 0,
          clockOutTime: null,
          clockOutLatitude: null,
          clockOutLongitude: null,
          clockOutPhotoUrl: null,
          clockOutDistanceMeters: null,
          geofenceRadiusMeters: 100,
          siteLatitude: -6.566873,
          siteLongitude: 106.857802,
        },
      ]);

      const response = await service.getAttendanceRecords({
        siteName: 'site proyek demo',
        division: 'Security',
        page: 1,
        limit: 5,
      });

      expect(response.recordsTotal).toBe(1);
      expect(response.data.length).toBe(1);
      const item = response.data[0];
      expect(item.siteName).toBe('site proyek demo');
      expect(item.personilName).toBe('budi satpam test');
      expect(item.division).toBe('Security');
      expect(item.clockInWithinGeofence).toBe(true);
      expect(item.isLate).toBe(false);
      expect(item.isClockedOut).toBe(false);
    });

    it('TC-ATT-09: should return complete attendance detail with Leaflet polyline points', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-2030',
        userId: 'usr-2',
        personilName: 'akmal',
        userAvatar: 'foto/6accb7f71da6d.jpg',
        division: 'Cleaning Service',
        siteName: 'site proyek demo',
        clockInTime: '2026-10-12T17:36:20Z',
        clockInLatitude: -6.56269,
        clockInLongitude: 106.856161,
        clockInPhotoUrl: 'foto-patroli/6accb8240bdd2',
        clockInDistanceMeters: 480,
        clockOutTime: '2026-10-12T17:38:02Z',
        clockOutLatitude: -6.56269,
        clockOutLongitude: 106.856161,
        clockOutPhotoUrl: 'foto-patroli/6accb88a48052',
        clockOutDistanceMeters: 480,
        geofenceRadiusMeters: 100,
        siteLatitude: -6.566873,
        siteLongitude: 106.857802,
      });

      const detail = await service.getAttendanceDetail('att-2030');

      expect(detail.id).toBe('att-2030');
      expect(detail.personilName).toBe('akmal');
      expect(detail.locationsIn.length).toBe(2);
      expect(detail.locationsIn[0].label).toContain('Lokasi absen masuk akmal');
      expect(detail.locationsIn[1].label).toBe('Lokasi Area / Site');
      expect(detail.locationsOut.length).toBe(2);
      expect(detail.distanceInMeters).toBe(480);
    });

    it('MON-04: getAttendanceRecords and getAttendanceDetail should query s.coordinates (not non-existent s.location_coordinates)', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({ total: '0' });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      await service.getAttendanceRecords({ page: 1, limit: 10 });
      const [recordsSql] = (dbMock.query as jest.Mock).mock.calls[0];
      expect(recordsSql).toContain('s.coordinates');
      expect(recordsSql).not.toContain('s.location_coordinates');

      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-1',
        userId: 'usr-1',
        personilName: 'Test',
        division: 'Security',
        siteName: 'Site',
        clockInTime: '2026-11-27T00:00:00Z',
        clockInLatitude: -6.56,
        clockInLongitude: 106.81,
        geofenceRadiusMeters: 100,
        siteLatitude: -6.56,
        siteLongitude: 106.81,
      });

      await service.getAttendanceDetail('att-1');
      const [detailSql] = (dbMock.queryOne as jest.Mock).mock.calls[1];
      expect(detailSql).toContain('s.coordinates');
      expect(detailSql).not.toContain('s.location_coordinates');
    });

    it('FINAL-FIX-03: getTodayStatus should find active cross-day night shift (clock_out_at IS NULL) and use Asia/Jakarta date', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-night-1',
        attendance_date: '2026-11-26',
        clock_in_at: '2026-11-26T16:00:00.000Z', // 23:00 WIB
        clock_out_at: null,
        status_type: 1,
        shift_name: 'Shift Malam (23:00 - 07:00)',
      });

      const active = await service.getTodayStatus('usr-1');
      expect(active).not.toBeNull();
      expect(active?.id).toBe('att-night-1');
      const [sql] = (dbMock.queryOne as jest.Mock).mock.calls[0];
      expect(sql).toContain("AT TIME ZONE 'Asia/Jakarta'");
      expect(sql).toContain('a.clock_out_at IS NULL');
    });

    it('TC-ATT-10: should return filtered personil options list', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        { id: 'usr-1', name: 'budi satpam test', division: 'Security', siteName: 'site proyek demo' },
      ]);

      const options = await service.getPersonilOptions('site proyek demo', 'Security');

      expect(options.length).toBe(1);
      expect(options[0].name).toBe('budi satpam test');
      expect(options[0].division).toBe('Security');
    });
  });

  describe('Audit Remediation: WIB Timezone, Late Calculation, Idempotency & Leave Safety', () => {
    it('TC-AUDIT-01: Akmal 12:58 WIB (05:58:00.916Z) formats as 12:58:00 WIB in getAttendanceRecords and getAttendanceDetail', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({ total: '1' });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        {
          id: 'bec25056-41d1-42fe-8cfe-ec17a409affa',
          userId: 'a0000000-0000-0000-0000-000000000007',
          siteId: '11111111-1111-1111-1111-111111111111',
          siteName: 'Kantor Pusat & Operasional Bogor',
          personilName: 'Akmal Subagja',
          division: 'CLEANING',
          userAvatar: null,
          date: '2026-11-29',
          statusType: 2,
          clockInTime: '2026-11-29T05:58:00.916Z',
          clockOutTime: '2026-11-29T05:59:18.301Z',
          isLate: true,
          lateMinutes: 343,
          geofenceRadiusMeters: 100,
          clockInDistanceMeters: 5070,
          clockOutDistanceMeters: 5070,
        },
      ]);

      const res = await service.getAttendanceRecords({ search: 'akmal', startDate: '2026-11-29', endDate: '2026-11-29' });
      expect(res.data[0].clockInDateStr).toBe('Minggu, 29 Nov 2026');
      expect(res.data[0].clockInTimeStr).toBe('12:58:00');
      expect(res.data[0].clockOutTimeStr).toBe('12:59:18');
      expect(res.data[0].clockInAt).toBe('2026-11-29T05:58:00.916Z');

      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'bec25056-41d1-42fe-8cfe-ec17a409affa',
        userId: 'a0000000-0000-0000-0000-000000000007',
        personilName: 'Akmal Subagja',
        siteName: 'Kantor Pusat & Operasional Bogor',
        division: 'CLEANING',
        date: '2026-11-29',
        statusType: 2,
        clockInTime: '2026-11-29T05:58:00.916Z',
        clockOutTime: '2026-11-29T05:59:18.301Z',
      });
      const detail = await service.getAttendanceDetail('bec25056-41d1-42fe-8cfe-ec17a409affa');
      expect(detail.clockInDateFull).toBe('Minggu, 29 Nov 2026 | 12:58:00');
      expect(detail.clockOutDateFull).toBe('Minggu, 29 Nov 2026 | 12:59:18');
    });

    it('TC-AUDIT-02: calculateLateMinutes computes 343m for 12:58 WIB on Shift Pagi (07:00) and 50m for 00:05 WIB on Shift Malam (23:00)', () => {
      const akmalClockIn = new Date('2026-11-29T05:58:00.916Z'); // 12:58 WIB
      expect(service.calculateLateMinutes(akmalClockIn, '07:00:00', 15, 'Shift Pagi (07:00 - 15:00)')).toBe(343);

      const nightPostMidnight = new Date('2026-11-28T17:05:00.000Z'); // 2026-11-29 00:05 WIB (65m after 23:00 WIB)
      expect(service.calculateLateMinutes(nightPostMidnight, '23:00:00', 15, 'Shift Malam (23:00 - 07:00)')).toBe(50);
    });

    it('TC-AUDIT-03: getAttendanceMatrix queries clock_in_at AT TIME ZONE Asia/Jakarta and avoids u.site_id', async () => {
      (dbMock.query as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await service.getAttendanceMatrix({ month: '2026-11', siteId: '11111111-1111-1111-1111-111111111111' });
      const [usersSql] = (dbMock.query as jest.Mock).mock.calls[0];
      const [attSql] = (dbMock.query as jest.Mock).mock.calls[1];
      expect(usersSql).not.toContain('u.site_id');
      expect(attSql).toContain("AT TIME ZONE 'Asia/Jakarta'");
    });

    it('TC-AUDIT-04: clockOut is idempotent when dto.id is provided on already clocked-out record', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({
        id: 'att-out-1',
        user_id: 'usr-1',
        site_id: 'site-1',
        attendance_date: '2026-11-29',
        status_type: 2,
        shift_name: 'Shift Pagi (07:00 - 15:00)',
        clock_in_at: '2026-11-29T00:00:00Z',
        clock_out_at: '2026-11-29T08:00:00Z',
        clock_in_distance_meters: 10,
        clock_out_distance_meters: 12,
        work_duration_minutes: 480,
        overtime_minutes: 0,
        division: 'SECURITY',
        geofence_radius_meters: 100,
      });

      const res = await service.clockOut('usr-1', {
        id: 'offline-tx-1',
        attendanceId: 'att-out-1',
        latitude: -6.2,
        longitude: 106.8,
      });
      expect(res.id).toBe('att-out-1');
      expect(res.status).toBe(AttendanceStatus.OUT);
    });

    it('TC-AUDIT-05: leave records (statusType=3) never trigger isLupaAbsenPulang in getAttendanceRecords', async () => {
      (dbMock.queryOne as jest.Mock).mockResolvedValueOnce({ total: '1' });
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        {
          id: 'leave-1',
          siteName: 'Kantor Pusat',
          division: 'SECURITY',
          personilName: 'Budi',
          date: '2026-11-01',
          statusType: 3,
          clockInTime: null,
          clockOutTime: null,
          clockInDistanceMeters: null,
          clockOutDistanceMeters: null,
          geofenceRadiusMeters: 100,
        },
      ]);

      const res = await service.getAttendanceRecords({});
      expect(res.data[0].isLupaAbsenPulang).toBe(false);
      expect(res.data[0].clockInTimeStr).toBe('-');
    });

    it('TC-SOP-01/04: resolveShiftPolicy locks user with default_shift=PAGI even at 13:05 WIB', () => {
      const clockInAt1305Wib = new Date('2026-11-29T06:05:00.000Z'); // 13:05 WIB
      const policy = service.resolveShiftPolicy(
        { division: 'SECURITY', default_shift: 'PAGI' },
        { shift_pagi_in: '07:00:00', shift_pagi_out: '15:00:00', shift_siang_in: '15:00:00' },
        clockInAt1305Wib,
      );
      expect(policy.shiftName).toBe('Shift Pagi (07:00 - 15:00)');
      expect(service.calculateLateMinutes(clockInAt1305Wib, policy.shiftStartTime, 15, policy.shiftName)).toBe(350);
    });

    it('TC-SOP-02: calculateWorkingHours respects working_hours_per_day=9 and calculateEarlyDepartureMinutes detects early out', () => {
      const inAt = new Date('2026-11-29T01:00:00.000Z'); // 08:00 WIB
      const outAt = new Date('2026-11-29T10:00:00.000Z'); // 17:00 WIB (9 hours)
      const calc = service.calculateWorkingHours(inAt, outAt, 9);
      expect(calc.durationMinutes).toBe(540);
      expect(calc.overtimeMinutes).toBe(0);

      const earlyOut = new Date('2026-11-29T09:30:00.000Z'); // 16:30 WIB (30m before 17:00)
      expect(service.calculateEarlyDepartureMinutes(inAt, earlyOut, '08:00:00', '17:00:00')).toBe(30);
    });

    it('TC-SOP-05: correctAttendance recalculates late_minutes and duration in WIB', async () => {
      (dbMock.queryOne as jest.Mock)
        .mockResolvedValueOnce({
          id: 'att-corr-1',
          user_id: 'usr-1',
          site_id: 'site-1',
          division: 'CLEANING',
          default_shift: 'PAGI',
          working_hours_per_day: 8,
          geofence_radius_meters: 100,
          shift_pagi_in: '07:00:00',
          shift_pagi_out: '15:00:00',
          clock_in_at: '2026-11-29T05:58:00.916Z',
          clock_out_at: null,
          status_type: 1,
        })
        .mockResolvedValueOnce({
          id: 'att-corr-1',
          userId: 'usr-1',
          siteId: 'site-1',
          date: '2026-11-29',
          statusType: 2,
          shiftName: 'Shift Pagi (07:00 - 15:00)',
          clockInTime: '2026-11-29T00:00:00.000Z',
          clockOutTime: '2026-11-29T08:00:00.000Z',
          isLate: false,
          lateMinutes: 0,
          earlyDepartureMinutes: 0,
          workDurationMinutes: 480,
          overtimeMinutes: 0,
        });

      const res = await service.correctAttendance('att-corr-1', 'admin-1', {
        clockInAt: '2026-11-29T07:00:00+07:00',
        clockOutAt: '2026-11-29T15:00:00+07:00',
        correctionNotes: 'Koreksi lupa absen pulang',
      });
      expect(res.status).toBe(AttendanceStatus.OUT);
      expect(res.lateMinutes).toBe(0);
      expect(res.effectiveWorkingMinutes).toBe(480);
    });

    it('TC-HIST-01: getUserHistory maps isLate=true when lateMinutes > 0 and includes siteName', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([
        {
          id: 'att-late-1',
          userId: 'usr-fauzan',
          siteId: 'site-1',
          siteName: 'Kantor Pusat',
          date: '2026-11-25',
          statusType: 1,
          shiftName: 'Shift Staff (08:00 - 17:00)',
          clockInTime: '2026-11-25T05:00:00.000Z',
          clockInDistanceMeters: 15,
          isLate: false,
          lateMinutes: 240,
          earlyDepartureMinutes: 0,
          workDurationMinutes: 0,
          overtimeMinutes: 0,
        },
      ]);

      const history = await service.getUserHistory('usr-fauzan', 30);
      expect(history).toHaveLength(1);
      expect(history[0].isLate).toBe(true);
      expect(history[0].lateMinutes).toBe(240);
      expect(history[0].siteName).toBe('Kantor Pusat');
    });

    it('TC-HIST-02: getUserHistory filters by dateFrom and dateTo when provided', async () => {
      (dbMock.query as jest.Mock).mockResolvedValueOnce([]);

      await service.getUserHistory('usr-akmal', 30, '2026-11-01', '2026-11-30');
      expect(dbMock.query).toHaveBeenCalledWith(
        expect.stringContaining('a.attendance_date >='),
        ['usr-akmal', '2026-11-01', '2026-11-30', 30],
      );
    });

    it('TC-SHIFT-DYN-01: resolveShiftPolicy prioritizes role-specific site_shifts over general shifts', () => {
      const clockIn0610Wib = new Date('2026-11-29T23:10:00.000Z'); // 06:10 WIB next day
      const siteWithDynamicShifts = {
        shift_pagi_in: '07:00:00',
        shift_pagi_out: '15:00:00',
        shifts: [
          { name: 'Shift CS Pagi', startTime: '06:00:00', endTime: '14:00:00', targetRoles: ['CLEANER'] },
          { name: 'Shift Pagi', startTime: '07:00:00', endTime: '15:00:00', targetRoles: [] },
        ],
      };

      const cleanerPolicy = service.resolveShiftPolicy(
        { role: 'CLEANER', division: 'CLEANING', default_shift: 'AUTO' },
        siteWithDynamicShifts,
        clockIn0610Wib,
      );
      expect(cleanerPolicy.shiftName).toBe('Shift CS Pagi');
      expect(cleanerPolicy.shiftStartTime).toBe('06:00:00');
      expect(service.calculateLateMinutes(clockIn0610Wib, cleanerPolicy.shiftStartTime, 15, cleanerPolicy.shiftName)).toBe(0);

      const securityPolicy = service.resolveShiftPolicy(
        { role: 'SECURITY_OFFICER', division: 'SECURITY', default_shift: 'AUTO' },
        siteWithDynamicShifts,
        clockIn0610Wib,
      );
      expect(securityPolicy.shiftName).toBe('Shift Pagi');
      expect(securityPolicy.shiftStartTime).toBe('07:00:00');
    });
  });
});
