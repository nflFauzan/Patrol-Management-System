import { Injectable, BadRequestException, NotFoundException, Optional, Logger } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';
import { EventsGateway } from '../gateway/events.gateway';
import { saveBase64Image, normalizePhotoUrl } from '../../common/utils/file-upload.util';
import {
  DEFAULT_TIMEZONE,
  getLocalDateStr,
  getLocalMonthStr,
  getLocalHour,
  shiftDateStr,
  buildZonedInstant,
  formatIndonesianDate as formatIdDateWib,
  formatLocalTime,
} from '../../common/utils/timezone.util';
import {
  ClockInRequestDto,
  ClockOutRequestDto,
  LeaveRequestDto,
  CorrectAttendanceDto,
  ApproveLeaveDto,
  Attendance,
  AttendanceStatus,
  AttendanceMatrixResponse,
  AttendanceMatrixRow,
  AttendanceMatrixDay,
  AttendanceMatrixStatusCode,
  UserRole,
  Division,
  AttendanceFilterDto,
  AttendanceRecordsResponse,
  AttendanceRecordItem,
  AttendanceDetailResponse,
  AttendancePersonilOption
} from '@patrol/types';

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    private db: DatabaseService,
    @Optional() private eventsGateway?: EventsGateway,
  ) { }

  /**
   * Helper to map DB row to Attendance domain object
   */
  private mapRowToAttendance(row: any): Attendance {
    const isClockInWithinGeofence = row.clockInDistanceMeters !== null
      ? Number(row.clockInDistanceMeters) <= (row.geofenceRadiusMeters || 100)
      : true;

    const isClockOutWithinGeofence = row.clockOutDistanceMeters !== null
      ? Number(row.clockOutDistanceMeters) <= (row.geofenceRadiusMeters || 100)
      : null;

    let status = AttendanceStatus.IN;
    if (row.statusType === 2) status = AttendanceStatus.OUT;
    else if (row.statusType === 3) {
      status = row.leaveReason?.toLowerCase().includes('sakit')
        ? AttendanceStatus.SICK
        : AttendanceStatus.PERMISSION;
    }

    const workDurationMins = Number(row.workDurationMinutes || 0);
    const overtimeMins = Number(row.overtimeMinutes || 0);
    const lateMinutes = Number(row.lateMinutes || 0);

    return {
      id: row.id,
      userId: row.userId,
      siteId: row.siteId,
      siteName: row.siteName ?? null,
      shiftId: row.shiftName || 'SHIFT_PAGI',
      division: row.division || 'SECURITY',
      date: typeof row.date === 'string' ? row.date : (row.date instanceof Date ? getLocalDateStr(row.date, DEFAULT_TIMEZONE) : ''),
      clockInTime: row.clockInTime || null,
      clockInLatitude: row.clockInLatitude ? Number(row.clockInLatitude) : null,
      clockInLongitude: row.clockInLongitude ? Number(row.clockInLongitude) : null,
      clockInPhotoUrl: normalizePhotoUrl(row.clockInPhotoUrl),
      clockInWithinGeofence: isClockInWithinGeofence,
      clockInDistanceMeters: row.clockInDistanceMeters !== null ? Number(row.clockInDistanceMeters) : null,
      clockOutTime: row.clockOutTime || null,
      clockOutLatitude: row.clockOutLatitude ? Number(row.clockOutLatitude) : null,
      clockOutLongitude: row.clockOutLongitude ? Number(row.clockOutLongitude) : null,
      clockOutPhotoUrl: normalizePhotoUrl(row.clockOutPhotoUrl),
      clockOutWithinGeofence: isClockOutWithinGeofence,
      clockOutDistanceMeters: row.clockOutDistanceMeters !== null ? Number(row.clockOutDistanceMeters) : null,
      status,
      leaveReason: row.leaveReason || null,
      leaveAttachmentUrl: row.attachmentKey || null,
      isLate: Boolean(row.isLate) || lateMinutes > 0,
      lateMinutes,
      earlyDepartureMinutes: Number(row.earlyDepartureMinutes || 0),
      effectiveWorkingMinutes: workDurationMins,
      isOvertime: overtimeMins > 0,
      overtimeMinutes: overtimeMins,
      notes: row.notes || null,
      createdAt: row.createdAt || new Date().toISOString(),
      updatedAt: row.createdAt || new Date().toISOString(),
    };
  }

  async getTodayStatus(userId: string): Promise<Attendance | null> {
    const sql = `
      SELECT 
        a.id, a.user_id AS "userId", a.site_id AS "siteId", a.attendance_date AS "date",
        a.status_type AS "statusType", a.shift_name AS "shiftName",
        a.clock_in_at AS "clockInTime",
        ST_Y(a.clock_in_coordinates::geometry) AS "clockInLatitude",
        ST_X(a.clock_in_coordinates::geometry) AS "clockInLongitude",
        a.clock_in_photo_key AS "clockInPhotoUrl",
        a.clock_in_distance_meters AS "clockInDistanceMeters",
        a.is_late AS "isLate", a.late_minutes AS "lateMinutes",
        a.clock_out_at AS "clockOutTime",
        ST_Y(a.clock_out_coordinates::geometry) AS "clockOutLatitude",
        ST_X(a.clock_out_coordinates::geometry) AS "clockOutLongitude",
        a.clock_out_photo_key AS "clockOutPhotoUrl",
        a.clock_out_distance_meters AS "clockOutDistanceMeters",
        a.work_duration_minutes AS "workDurationMinutes",
        a.overtime_minutes AS "overtimeMinutes",
        a.reason AS "leaveReason", a.notes, a.created_at AS "createdAt",
        u.division, s.geofence_radius_meters AS "geofenceRadiusMeters"
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE a.user_id = $1
        AND (
          a.attendance_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date
          OR (a.clock_out_at IS NULL AND a.clock_in_at >= NOW() - INTERVAL '24 hours')
        )
      ORDER BY a.created_at DESC
      LIMIT 1
    `;

    const row = await this.db.queryOne<any>(sql, [userId]);
    return row ? this.mapRowToAttendance(row) : null;
  }

  /**
   * Helper: Calculate late minutes based on shift time and grace period in target timezone (WIB)
   */
  calculateLateMinutes(
    checkInDate: Date,
    shiftStartTimeStr: string,
    gracePeriodMinutes = 15,
    shiftName?: string,
    timeZone: string = DEFAULT_TIMEZONE,
  ): number {
    const checkInDateStr = getLocalDateStr(checkInDate, timeZone);
    const checkInHour = getLocalHour(checkInDate, timeZone);
    const [startHour] = shiftStartTimeStr.split(':').map(Number);

    // Night shift crossing midnight: check-in between 00:00-03:59 belongs to previous day's shift start (e.g. 23:00)
    const isNightShift = Boolean(shiftName?.toLowerCase().includes('malam')) || startHour >= 20;
    const anchorDateStr = isNightShift && checkInHour < 4
      ? shiftDateStr(checkInDateStr, -1)
      : checkInDateStr;

    const shiftStart = buildZonedInstant(anchorDateStr, shiftStartTimeStr, timeZone);

    const diffMs = checkInDate.getTime() - shiftStart.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));

    if (diffMins > gracePeriodMinutes) {
      return diffMins - gracePeriodMinutes;
    }
    return 0;
  }

  private async loadDynamicShiftsForSite(siteId?: string): Promise<any[]> {
    if (!siteId) return [];
    try {
      const rows =
        (await this.db.query<any>(
          `SELECT name, start_time::text AS "startTime", end_time::text AS "endTime", target_roles AS "targetRoles"
           FROM site_shifts
           WHERE site_id = $1 AND is_active = true
           ORDER BY sort_order ASC, created_at ASC`,
          [siteId],
        )) || [];
      return rows.map((r) => ({
        name: r.name,
        startTime: String(r.startTime || '07:00:00'),
        endTime: String(r.endTime || '15:00:00'),
        targetRoles: Array.isArray(r.targetRoles) ? r.targetRoles : [],
      }));
    } catch {
      return [];
    }
  }

  /**
   * Resolve shift policy using dynamic site_shifts (role-targeted > general) or fallback to legacy site shift columns
   */
  resolveShiftPolicy(
    user: { division?: string; role?: string; security_rank?: string; default_shift?: string },
    site: any,
    clockInDate: Date,
  ): { shiftName: string; shiftStartTime: string; shiftEndTime: string } {
    const dynamicShifts = Array.isArray(site?.shifts) ? site.shifts : [];
    const defaultShift = String(user?.default_shift || 'AUTO').toUpperCase();

    if (dynamicShifts.length > 0) {
      const userRole = String(user?.role || '').toUpperCase();
      const roleSpecific = dynamicShifts.filter(
        (s: any) =>
          Array.isArray(s.targetRoles) &&
          s.targetRoles.some((r: string) => String(r).toUpperCase() === userRole),
      );
      const generalShifts = dynamicShifts.filter(
        (s: any) => !Array.isArray(s.targetRoles) || s.targetRoles.length === 0,
      );
      const candidates =
        roleSpecific.length > 0
          ? roleSpecific
          : generalShifts.length > 0
            ? generalShifts
            : dynamicShifts;

      if (defaultShift !== 'AUTO') {
        const keywordMatch = candidates.find((s: any) =>
          String(s.name || '').toUpperCase().includes(defaultShift),
        );
        if (keywordMatch) {
          return {
            shiftName: keywordMatch.name,
            shiftStartTime: keywordMatch.startTime,
            shiftEndTime: keywordMatch.endTime,
          };
        }
      }

      const wibTimeParts = new Intl.DateTimeFormat('en-GB', {
        timeZone: DEFAULT_TIMEZONE,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
        .format(clockInDate)
        .split(':');
      const nowMins = (Number(wibTimeParts[0]) % 24) * 60 + Number(wibTimeParts[1] || 0);

      let bestShift = candidates[0];
      let bestDistance = Infinity;
      for (const s of candidates) {
        const [sh, sm] = String(s.startTime || '07:00').split(':').map(Number);
        const startMins = (Number.isFinite(sh) ? sh : 7) * 60 + (Number.isFinite(sm) ? sm : 0);
        const rawDiff = Math.abs(nowMins - startMins);
        const circularDiff = Math.min(rawDiff, 1440 - rawDiff);
        if (circularDiff < bestDistance) {
          bestDistance = circularDiff;
          bestShift = s;
        }
      }

      return {
        shiftName: bestShift.name,
        shiftStartTime: bestShift.startTime,
        shiftEndTime: bestShift.endTime,
      };
    }

    const isChief =
      defaultShift === 'CHIEF' ||
      String(user?.security_rank || '').toUpperCase() === 'CHIEF' ||
      String(user?.role || '').toUpperCase() === 'CHIEF';
    const isStaff = defaultShift === 'STAFF' || (defaultShift === 'AUTO' && String(user?.division || '').toUpperCase() === 'STAFF');

    if (isChief) {
      return {
        shiftName: 'Shift Chief',
        shiftStartTime: site?.shift_chief_in || site?.shift_pagi_in || '07:00:00',
        shiftEndTime: site?.shift_chief_out || site?.shift_pagi_out || '17:00:00',
      };
    }
    if (isStaff) {
      return {
        shiftName: 'Shift Staff (08:00 - 17:00)',
        shiftStartTime: site?.shift_staff_in || '08:00:00',
        shiftEndTime: site?.shift_staff_out || '17:00:00',
      };
    }
    if (defaultShift === 'PAGI') {
      return {
        shiftName: 'Shift Pagi (07:00 - 15:00)',
        shiftStartTime: site?.shift_pagi_in || '07:00:00',
        shiftEndTime: site?.shift_pagi_out || '15:00:00',
      };
    }
    if (defaultShift === 'SIANG') {
      return {
        shiftName: 'Shift Siang (15:00 - 23:00)',
        shiftStartTime: site?.shift_siang_in || '15:00:00',
        shiftEndTime: site?.shift_siang_out || '23:00:00',
      };
    }
    if (defaultShift === 'MALAM') {
      return {
        shiftName: 'Shift Malam (23:00 - 07:00)',
        shiftStartTime: site?.shift_malam_in || '23:00:00',
        shiftEndTime: site?.shift_malam_out || '07:00:00',
      };
    }

    const wibHour = getLocalHour(clockInDate, DEFAULT_TIMEZONE);
    if (wibHour >= 13 && wibHour < 20) {
      return {
        shiftName: 'Shift Siang (15:00 - 23:00)',
        shiftStartTime: site?.shift_siang_in || '15:00:00',
        shiftEndTime: site?.shift_siang_out || '23:00:00',
      };
    }
    if (wibHour >= 20 || wibHour < 4) {
      return {
        shiftName: 'Shift Malam (23:00 - 07:00)',
        shiftStartTime: site?.shift_malam_in || '23:00:00',
        shiftEndTime: site?.shift_malam_out || '07:00:00',
      };
    }
    return {
      shiftName: 'Shift Pagi (07:00 - 15:00)',
      shiftStartTime: site?.shift_pagi_in || '07:00:00',
      shiftEndTime: site?.shift_pagi_out || '15:00:00',
    };
  }

  /**
   * Helper: Calculate early departure minutes against shift end time in WIB
   */
  calculateEarlyDepartureMinutes(
    clockInDate: Date,
    clockOutDate: Date,
    shiftStartTimeStr: string,
    shiftEndTimeStr: string,
    timeZone: string = DEFAULT_TIMEZONE,
  ): number {
    if (!shiftEndTimeStr) return 0;
    const inDateStr = getLocalDateStr(clockInDate, timeZone);
    const [startH] = shiftStartTimeStr.split(':').map(Number);
    const [endH] = shiftEndTimeStr.split(':').map(Number);

    const inHour = getLocalHour(clockInDate, timeZone);
    const startAnchor = startH >= 20 && inHour < 4 ? shiftDateStr(inDateStr, -1) : inDateStr;
    const endAnchor = endH <= startH ? shiftDateStr(startAnchor, 1) : startAnchor;

    const shiftEndInstant = buildZonedInstant(endAnchor, shiftEndTimeStr, timeZone);
    if (clockOutDate.getTime() < shiftEndInstant.getTime()) {
      return Math.floor((shiftEndInstant.getTime() - clockOutDate.getTime()) / (1000 * 60));
    }
    return 0;
  }

  /**
   * Helper: Calculate working duration and overtime (respects user working_hours_per_day)
   */
  calculateWorkingHours(
    clockInDate: Date,
    clockOutDate: Date,
    standardWorkingHours = 8,
  ): { durationMinutes: number; overtimeMinutes: number } {
    let diffMs = clockOutDate.getTime() - clockInDate.getTime();
    if (diffMs < 0) {
      // Cross-midnight adjustment
      diffMs += 24 * 60 * 60 * 1000;
    }

    const durationMinutes = Math.max(0, Math.floor(diffMs / (1000 * 60)));
    const standardShiftMinutes = (Number(standardWorkingHours) || 8) * 60;
    const overtimeMinutes = Math.max(0, durationMinutes - standardShiftMinutes);

    return { durationMinutes, overtimeMinutes };
  }

  async clockIn(userId: string, dto: ClockInRequestDto): Promise<Attendance> {
    // Idempotency check: if client already submitted this attendance transaction ID
    if (dto.id) {
      const existingById = await this.db.queryOne<any>(
        `SELECT 
          a.id, a.user_id AS "userId", a.site_id AS "siteId", a.attendance_date AS "date",
          a.status_type AS "statusType", a.shift_name AS "shiftName",
          a.clock_in_at AS "clockInTime",
          ST_Y(a.clock_in_coordinates::geometry) AS "clockInLatitude",
          ST_X(a.clock_in_coordinates::geometry) AS "clockInLongitude",
          a.clock_in_photo_key AS "clockInPhotoUrl",
          a.clock_in_distance_meters AS "clockInDistanceMeters",
          a.is_late AS "isLate", a.late_minutes AS "lateMinutes",
          a.clock_out_at AS "clockOutTime",
          ST_Y(a.clock_out_coordinates::geometry) AS "clockOutLatitude",
          ST_X(a.clock_out_coordinates::geometry) AS "clockOutLongitude",
          a.clock_out_photo_key AS "clockOutPhotoUrl",
          a.clock_out_distance_meters AS "clockOutDistanceMeters",
          a.work_duration_minutes AS "workDurationMinutes",
          a.overtime_minutes AS "overtimeMinutes",
          a.reason AS "leaveReason", a.notes, a.created_at AS "createdAt",
          u.division, s.geofence_radius_meters AS "geofenceRadiusMeters"
        FROM attendances a
        JOIN users u ON a.user_id = u.id
        JOIN sites s ON a.site_id = s.id
        WHERE a.id = $1`,
        [dto.id],
      );
      if (existingById) {
        return this.mapRowToAttendance(existingById);
      }
    }

    // 1. Verify not already clocked in or on leave today
    const clockInDate = dto.deviceTimestamp ? new Date(dto.deviceTimestamp) : new Date();
    const attendanceDateStr = getLocalDateStr(clockInDate, DEFAULT_TIMEZONE);

    const existing = await this.getTodayStatus(userId);
    if (existing && existing.clockInTime) {
      throw new BadRequestException('You have already clocked in today');
    }
    if (
      existing &&
      existing.date === attendanceDateStr &&
      (existing.status === AttendanceStatus.SICK || existing.status === AttendanceStatus.PERMISSION)
    ) {
      throw new BadRequestException('You already have an approved/recorded leave for today');
    }

    // 2. PostGIS Geofence Verification
    const geofence = await this.db.checkSiteGeofence(dto.siteId, dto.latitude, dto.longitude);

    // 3. User & Site details for shift
    const user = await this.db.queryOne<any>(`SELECT full_name, division, role, security_rank, default_shift FROM users WHERE id = $1`, [userId]);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const site = await this.db.queryOne<any>(
      `SELECT name, shift_pagi_in, shift_pagi_out, shift_siang_in, shift_siang_out, shift_malam_in, shift_malam_out, shift_staff_in, shift_staff_out, shift_chief_in, shift_chief_out, geofence_radius_meters FROM sites WHERE id = $1`,
      [dto.siteId],
    );
    const siteShifts = await this.loadDynamicShiftsForSite(dto.siteId);

    const { shiftName, shiftStartTime } = this.resolveShiftPolicy(
      user,
      site ? { ...site, shifts: siteShifts } : { shifts: siteShifts },
      clockInDate,
    );

    const lateMinutes = this.calculateLateMinutes(clockInDate, shiftStartTime, 15, shiftName);
    const isLate = lateMinutes > 0;

    // 4. Save photo key if provided
    const photoKey = dto.photoBase64 ? saveBase64Image(dto.photoBase64, 'selfie_in', userId) : null;

    // 5. Insert attendance record (preserving offline device timestamp & client id)
    const insertSql = dto.id
      ? `
        INSERT INTO attendances (
          id, user_id, site_id, attendance_date, status_type, shift_name,
          clock_in_at, clock_in_coordinates, clock_in_photo_key,
          clock_in_distance_meters, is_late, late_minutes, notes
        )
        VALUES (
          $1, $2, $3, $4, 1, $13,
          $5, ST_SetSRID(ST_MakePoint($7, $6), 4326),
          $8, $9, $10, $11, $12
        )
        RETURNING 
          id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
          status_type AS "statusType", shift_name AS "shiftName",
          clock_in_at AS "clockInTime",
          ST_Y(clock_in_coordinates::geometry) AS "clockInLatitude",
          ST_X(clock_in_coordinates::geometry) AS "clockInLongitude",
          clock_in_photo_key AS "clockInPhotoUrl",
          clock_in_distance_meters AS "clockInDistanceMeters",
          is_late AS "isLate", late_minutes AS "lateMinutes",
          clock_out_at AS "clockOutTime",
          clock_out_distance_meters AS "clockOutDistanceMeters",
          work_duration_minutes AS "workDurationMinutes",
          overtime_minutes AS "overtimeMinutes",
          reason AS "leaveReason", notes, created_at AS "createdAt"
      `
      : `
        INSERT INTO attendances (
          user_id, site_id, attendance_date, status_type, shift_name,
          clock_in_at, clock_in_coordinates, clock_in_photo_key,
          clock_in_distance_meters, is_late, late_minutes, notes
        )
        VALUES (
          $1, $2, $3, 1, $12,
          $4, ST_SetSRID(ST_MakePoint($6, $5), 4326),
          $7, $8, $9, $10, $11
        )
        RETURNING 
          id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
          status_type AS "statusType", shift_name AS "shiftName",
          clock_in_at AS "clockInTime",
          ST_Y(clock_in_coordinates::geometry) AS "clockInLatitude",
          ST_X(clock_in_coordinates::geometry) AS "clockInLongitude",
          clock_in_photo_key AS "clockInPhotoUrl",
          clock_in_distance_meters AS "clockInDistanceMeters",
          is_late AS "isLate", late_minutes AS "lateMinutes",
          clock_out_at AS "clockOutTime",
          clock_out_distance_meters AS "clockOutDistanceMeters",
          work_duration_minutes AS "workDurationMinutes",
          overtime_minutes AS "overtimeMinutes",
          reason AS "leaveReason", notes, created_at AS "createdAt"
      `;

    const insertParams = dto.id
      ? [
        dto.id,
        userId,
        dto.siteId,
        attendanceDateStr,
        clockInDate,
        dto.latitude,
        dto.longitude,
        photoKey,
        geofence.distanceMeters,
        isLate,
        lateMinutes,
        dto.notes || null,
        shiftName,
      ]
      : [
        userId,
        dto.siteId,
        attendanceDateStr,
        clockInDate,
        dto.latitude,
        dto.longitude,
        photoKey,
        geofence.distanceMeters,
        isLate,
        lateMinutes,
        dto.notes || null,
        shiftName,
      ];

    const row = await this.db.queryOne<any>(insertSql, insertParams);

    const attendance = this.mapRowToAttendance({
      ...row,
      division: user.division,
      geofenceRadiusMeters: site?.geofence_radius_meters || 100,
    });

    // 6. Broadcast real-time WebSocket event to Command Center
    if (this.eventsGateway?.server) {
      this.eventsGateway.server.emit('attendance:clock_in', {
        attendance,
        user,
        site: { name: site?.name },
      });
      this.logger.log(`Real-time WebSocket broadcast: attendance:clock_in for ${user.full_name}`);
    }

    return attendance;
  }

  async clockOut(userId: string, dto: ClockOutRequestDto): Promise<Attendance> {
    const existing = await this.db.queryOne<any>(
      `
      SELECT 
        a.*, u.full_name, u.division, u.role, u.security_rank, u.default_shift, u.working_hours_per_day,
        s.name as site_name, s.geofence_radius_meters,
        s.shift_pagi_in, s.shift_pagi_out, s.shift_siang_in, s.shift_siang_out,
        s.shift_malam_in, s.shift_malam_out, s.shift_staff_in, s.shift_staff_out,
        s.shift_chief_in, s.shift_chief_out
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE a.id = $1 AND a.user_id = $2
    `,
      [dto.attendanceId, userId],
    );

    if (!existing) {
      throw new NotFoundException('Attendance record not found');
    }

    if (existing.clock_out_at) {
      if (dto.id) {
        return this.mapRowToAttendance({
          id: existing.id,
          userId: existing.user_id,
          siteId: existing.site_id,
          date: existing.attendance_date,
          statusType: existing.status_type,
          shiftName: existing.shift_name,
          clockInTime: existing.clock_in_at,
          clockInPhotoUrl: existing.clock_in_photo_key,
          clockInDistanceMeters: existing.clock_in_distance_meters,
          isLate: existing.is_late,
          lateMinutes: existing.late_minutes,
          clockOutTime: existing.clock_out_at,
          clockOutPhotoUrl: existing.clock_out_photo_key,
          clockOutDistanceMeters: existing.clock_out_distance_meters,
          workDurationMinutes: existing.work_duration_minutes,
          overtimeMinutes: existing.overtime_minutes,
          leaveReason: existing.reason,
          notes: existing.notes,
          createdAt: existing.created_at,
          division: existing.division,
          geofenceRadiusMeters: existing.geofence_radius_meters,
        });
      }
      throw new BadRequestException('You have already clocked out for this attendance record');
    }

    // Geofence check on clock out
    const geofence = await this.db.checkSiteGeofence(existing.site_id, dto.latitude, dto.longitude);

    // Calculate effective working duration, overtime, and early departure
    const clockInDate = new Date(existing.clock_in_at);
    const clockOutDate = dto.deviceTimestamp ? new Date(dto.deviceTimestamp) : new Date();
    const { durationMinutes, overtimeMinutes } = this.calculateWorkingHours(
      clockInDate,
      clockOutDate,
      Number(existing.working_hours_per_day) || 8,
    );
    const siteShifts = await this.loadDynamicShiftsForSite(existing.site_id);
    const shiftPolicy = this.resolveShiftPolicy(existing, { ...existing, shifts: siteShifts }, clockInDate);
    const earlyDepartureMinutes = this.calculateEarlyDepartureMinutes(
      clockInDate,
      clockOutDate,
      shiftPolicy.shiftStartTime,
      shiftPolicy.shiftEndTime,
    );

    const photoKey = dto.photoBase64 ? saveBase64Image(dto.photoBase64, 'selfie_out', userId) : null;

    const updateSql = `
      UPDATE attendances
      SET 
        clock_out_at = $9,
        clock_out_coordinates = ST_SetSRID(ST_MakePoint($3, $2), 4326),
        clock_out_photo_key = $4,
        clock_out_distance_meters = $5,
        status_type = 2,
        work_duration_minutes = $6,
        overtime_minutes = $7,
        early_departure_minutes = $10,
        notes = COALESCE($8, notes)
      WHERE id = $1
      RETURNING 
        id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
        status_type AS "statusType", shift_name AS "shiftName",
        clock_in_at AS "clockInTime",
        ST_Y(clock_in_coordinates::geometry) AS "clockInLatitude",
        ST_X(clock_in_coordinates::geometry) AS "clockInLongitude",
        clock_in_photo_key AS "clockInPhotoUrl",
        clock_in_distance_meters AS "clockInDistanceMeters",
        is_late AS "isLate", late_minutes AS "lateMinutes",
        COALESCE(early_departure_minutes, 0) AS "earlyDepartureMinutes",
        clock_out_at AS "clockOutTime",
        ST_Y(clock_out_coordinates::geometry) AS "clockOutLatitude",
        ST_X(clock_out_coordinates::geometry) AS "clockOutLongitude",
        clock_out_photo_key AS "clockOutPhotoUrl",
        clock_out_distance_meters AS "clockOutDistanceMeters",
        work_duration_minutes AS "workDurationMinutes",
        overtime_minutes AS "overtimeMinutes",
        reason AS "leaveReason", notes, created_at AS "createdAt"
    `;

    const row = await this.db.queryOne<any>(updateSql, [
      dto.attendanceId,
      dto.latitude,
      dto.longitude,
      photoKey,
      geofence.distanceMeters,
      durationMinutes,
      overtimeMinutes,
      dto.notes || null,
      clockOutDate,
      earlyDepartureMinutes,
    ]);

    const attendance = this.mapRowToAttendance({
      ...row,
      division: existing.division,
      geofenceRadiusMeters: existing.geofence_radius_meters,
    });

    // Broadcast real-time WebSocket event
    if (this.eventsGateway?.server) {
      this.eventsGateway.server.emit('attendance:clock_out', {
        attendance,
        user: { full_name: existing.full_name, division: existing.division },
        site: { name: existing.site_name },
      });
      this.logger.log(`Real-time WebSocket broadcast: attendance:clock_out for ${existing.full_name}`);
    }

    return attendance;
  }

  async leaveRequest(userId: string, dto: LeaveRequestDto): Promise<Attendance> {
    const user = await this.db.queryOne<any>(`SELECT division FROM users WHERE id = $1`, [userId]);
    if (!user) throw new NotFoundException('User not found');

    if (dto.id) {
      const existingById = await this.db.queryOne<any>(
        `SELECT id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
                status_type AS "statusType", shift_name AS "shiftName",
                reason AS "leaveReason", attachment_key AS "attachmentKey", created_at AS "createdAt"
         FROM attendances WHERE id = $1`,
        [dto.id],
      );
      if (existingById) {
        return this.mapRowToAttendance({ ...existingById, division: user.division, geofenceRadiusMeters: 100 });
      }
    }

    const existingForDate = await this.db.queryOne<any>(
      `SELECT id FROM attendances WHERE user_id = $1 AND attendance_date = $2 LIMIT 1`,
      [userId, dto.date],
    );
    if (existingForDate) {
      throw new BadRequestException('Anda sudah memiliki catatan kehadiran atau izin pada tanggal tersebut');
    }

    const attachmentKey = dto.attachmentBase64 ? saveBase64Image(dto.attachmentBase64, 'leave', userId) : null;

    const sql = dto.id
      ? `
      INSERT INTO attendances (
        id, user_id, site_id, attendance_date, status_type, reason, attachment_key
      )
      VALUES ($1, $2, $3, $4, 3, $5, $6)
      RETURNING 
        id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
        status_type AS "statusType", shift_name AS "shiftName",
        reason AS "leaveReason", attachment_key AS "attachmentKey",
        created_at AS "createdAt"
    `
      : `
      INSERT INTO attendances (
        user_id, site_id, attendance_date, status_type, reason, attachment_key
      )
      VALUES ($1, $2, $3, 3, $4, $5)
      RETURNING 
        id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
        status_type AS "statusType", shift_name AS "shiftName",
        reason AS "leaveReason", attachment_key AS "attachmentKey",
        created_at AS "createdAt"
    `;

    const params = dto.id
      ? [dto.id, userId, dto.siteId, dto.date, dto.leaveReason, attachmentKey]
      : [userId, dto.siteId, dto.date, dto.leaveReason, attachmentKey];

    const row = await this.db.queryOne<any>(sql, params);

    return this.mapRowToAttendance({
      ...row,
      division: user.division,
      geofenceRadiusMeters: 100,
    });
  }

  /**
   * 100% Parity with patroli.site: Monitoring Absensi Matriks 1-31 Hari
   */
  async getAttendanceMatrix(query: { month?: string; siteId?: string; division?: string }): Promise<AttendanceMatrixResponse> {
    const targetMonth = query.month || getLocalMonthStr(new Date(), DEFAULT_TIMEZONE); // 'YYYY-MM'
    const [yearStr, monthStr] = targetMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const totalDays = new Date(year, month, 0).getDate();
    const startDate = `${targetMonth}-01`;
    const endDate = `${targetMonth}-${String(totalDays).padStart(2, '0')}`;
    const todayStr = getLocalDateStr(new Date(), DEFAULT_TIMEZONE);

    // 1. Fetch Users matching site/division filter
    let usersSql = `
      SELECT DISTINCT 
        u.id, u.full_name as "fullName", u.division, u.role,
        COALESCE(s.name, 'All Sites') as "siteName"
      FROM users u
      LEFT JOIN user_site_assignments usa ON u.id = usa.user_id
      LEFT JOIN sites s ON usa.site_id = s.id
      WHERE u.is_active = true
    `;
    const userParams: any[] = [];
    let pIdx = 1;

    if (query.siteId && query.siteId !== 'ALL') {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.siteId);
      if (isUuid) {
        usersSql += ` AND usa.site_id = $${pIdx}`;
        userParams.push(query.siteId);
        pIdx++;
      } else {
        usersSql += ` AND s.name ILIKE $${pIdx}`;
        userParams.push(`%${query.siteId}%`);
        pIdx++;
      }
    }
    if (query.division && query.division !== 'ALL') {
      usersSql += ` AND (u.division ILIKE $${pIdx} OR u.role ILIKE $${pIdx})`;
      userParams.push(`%${query.division}%`);
      pIdx++;
    }
    usersSql += ` ORDER BY u.full_name ASC`;

    const userRows = await this.db.query<any>(usersSql, userParams);

    // 2. Fetch all attendances in this date range (formatted in Asia/Jakarta)
    const attParams: any[] = [startDate, endDate];
    let attSiteFilter = '';
    if (query.siteId && query.siteId !== 'ALL' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.siteId)) {
      attSiteFilter = ` AND a.site_id = $3`;
      attParams.push(query.siteId);
    }
    const attSql = `
      SELECT 
        a.user_id as "userId",
        to_char(a.attendance_date, 'YYYY-MM-DD') as "date",
        EXTRACT(DAY FROM a.attendance_date)::int as "dayNumber",
        a.status_type as "statusType",
        to_char(a.clock_in_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') as "clockInTime",
        to_char(a.clock_out_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') as "clockOutTime"
      FROM attendances a
      WHERE a.attendance_date >= $1 AND a.attendance_date <= $2${attSiteFilter}
      ORDER BY a.created_at ASC
    `;
    const attRows = await this.db.query<any>(attSql, attParams);

    // Map attendances: userId -> dayNumber -> record
    const attMap = new Map<string, Map<number, any>>();
    for (const row of attRows) {
      if (!attMap.has(row.userId)) {
        attMap.set(row.userId, new Map());
      }
      attMap.get(row.userId)!.set(row.dayNumber, row);
    }

    // 3. Build Matrix Rows
    const rows: AttendanceMatrixRow[] = userRows.map((u) => {
      const userAtt = attMap.get(u.id);
      const days: Record<number, AttendanceMatrixDay> = {};
      let totalHadir = 0;
      let totalLupaAbsen = 0;
      let totalIzin = 0;

      for (let d = 1; d <= totalDays; d++) {
        const rec = userAtt ? userAtt.get(d) : undefined;
        const currentDayStr = `${targetMonth}-${String(d).padStart(2, '0')}`;

        if (!rec) {
          days[d] = { day: d, status: AttendanceMatrixStatusCode.OFF };
        } else if (rec.statusType === 2) {
          const isCrossMidnight = rec.clockOutTime && rec.clockInTime && rec.clockOutTime < rec.clockInTime;
          const status = isCrossMidnight ? AttendanceMatrixStatusCode.PULANG_CROSS_MIDNIGHT : AttendanceMatrixStatusCode.PULANG;
          days[d] = {
            day: d,
            status,
            clockInTime: rec.clockInTime,
            clockOutTime: rec.clockOutTime,
            shiftColor: '#4caf50',
            logs: [
              { type: 'M', time: rec.clockInTime, shiftColor: '#4caf50' },
              { type: isCrossMidnight ? 'P+' : 'P', time: rec.clockOutTime, shiftColor: '#4caf50' },
            ],
          };
          totalHadir++;
        } else if (rec.statusType === 1) {
          if (currentDayStr < todayStr) {
            days[d] = {
              day: d,
              status: AttendanceMatrixStatusCode.LUPA_ABSEN,
              clockInTime: rec.clockInTime,
              shiftColor: '#607d8b',
              logs: [
                { type: 'M', time: rec.clockInTime, shiftColor: '#607d8b' },
                { type: 'X', shiftColor: '#607d8b' },
              ],
            };
            totalLupaAbsen++;
          } else {
            days[d] = {
              day: d,
              status: AttendanceMatrixStatusCode.MASUK,
              clockInTime: rec.clockInTime,
              shiftColor: '#03a9f4',
              logs: [
                { type: 'M', time: rec.clockInTime, shiftColor: '#03a9f4' },
              ],
            };
            totalHadir++;
          }
        } else if (rec.statusType === 3) {
          days[d] = { day: d, status: AttendanceMatrixStatusCode.OFF };
          totalIzin++;
        } else {
          days[d] = { day: d, status: AttendanceMatrixStatusCode.OFF };
        }
      }

      return {
        userId: u.id,
        fullName: u.fullName,
        siteName: u.siteName,
        division: u.division as Division,
        role: u.role as UserRole,
        days,
        totalHadir,
        totalLupaAbsen,
        totalIzin,
      };
    });

    return {
      month: targetMonth,
      siteId: query.siteId,
      division: query.division as Division,
      totalDays,
      rows,
    };
  }

  async getUserHistory(
    userId: string,
    limit = 30,
    dateFrom?: string,
    dateTo?: string,
  ): Promise<Attendance[]> {
    const params: any[] = [userId];
    let filterSql = '';
    if (dateFrom) {
      params.push(dateFrom);
      filterSql += ` AND a.attendance_date >= $${params.length}`;
    }
    if (dateTo) {
      params.push(dateTo);
      filterSql += ` AND a.attendance_date <= $${params.length}`;
    }
    params.push(limit);

    const sql = `
      SELECT 
        a.id, a.user_id AS "userId", a.site_id AS "siteId", a.attendance_date AS "date",
        a.status_type AS "statusType", a.shift_name AS "shiftName",
        a.clock_in_at AS "clockInTime",
        ST_Y(a.clock_in_coordinates::geometry) AS "clockInLatitude",
        ST_X(a.clock_in_coordinates::geometry) AS "clockInLongitude",
        a.clock_in_photo_key AS "clockInPhotoUrl",
        a.clock_in_distance_meters AS "clockInDistanceMeters",
        a.is_late AS "isLate", a.late_minutes AS "lateMinutes",
        a.clock_out_at AS "clockOutTime",
        ST_Y(a.clock_out_coordinates::geometry) AS "clockOutLatitude",
        ST_X(a.clock_out_coordinates::geometry) AS "clockOutLongitude",
        a.clock_out_photo_key AS "clockOutPhotoUrl",
        a.clock_out_distance_meters AS "clockOutDistanceMeters",
        a.work_duration_minutes AS "workDurationMinutes",
        a.overtime_minutes AS "overtimeMinutes",
        a.reason AS "leaveReason", a.notes, a.created_at AS "createdAt",
        u.division, s.name AS "siteName", s.geofence_radius_meters AS "geofenceRadiusMeters"
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE a.user_id = $1${filterSql}
      ORDER BY a.attendance_date DESC, a.created_at DESC
      LIMIT $${params.length}
    `;

    const rows = await this.db.query<any>(sql, params);
    return rows.map((r) => this.mapRowToAttendance(r));
  }

  private formatIndonesianDate(d: Date): string {
    return formatIdDateWib(d, DEFAULT_TIMEZONE, true);
  }

  private formatTime(d: Date): string {
    return formatLocalTime(d, DEFAULT_TIMEZONE, true);
  }

  private formatLateDuration(minutes: number): string {
    if (!minutes || minutes <= 0) return '0 menit';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const parts: string[] = [];
    if (h > 0) parts.push(`${h} jam`);
    if (m > 0 || h === 0) parts.push(`${m} menit`);
    return parts.join(' ');
  }

  /**
   * 100% Parity Server-side Presensi (patroli.site/serverside-presensi.php)
   */
  async getAttendanceRecords(filter: AttendanceFilterDto): Promise<AttendanceRecordsResponse> {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.max(1, Math.min(1000, Number(filter.limit) || 5));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIndex = 1;

    if (filter.siteName && filter.siteName.trim()) {
      conditions.push(`s.name ILIKE $${paramIndex}`);
      params.push(`%${filter.siteName.trim()}%`);
      paramIndex++;
    }

    if (filter.division && filter.division.trim()) {
      conditions.push(`u.division ILIKE $${paramIndex}`);
      params.push(`%${filter.division.trim()}%`);
      paramIndex++;
    }

    if (filter.userName && filter.userName.trim()) {
      conditions.push(`u.full_name ILIKE $${paramIndex}`);
      params.push(`%${filter.userName.trim()}%`);
      paramIndex++;
    }

    if (filter.search && filter.search.trim()) {
      const q = `%${filter.search.trim()}%`;
      conditions.push(`(u.full_name ILIKE $${paramIndex} OR s.name ILIKE $${paramIndex} OR u.division ILIKE $${paramIndex})`);
      params.push(q);
      paramIndex++;
    }

    if (filter.startDate && filter.startDate.trim()) {
      conditions.push(`a.attendance_date >= $${paramIndex}`);
      params.push(filter.startDate.trim());
      paramIndex++;
    }

    if (filter.endDate && filter.endDate.trim()) {
      conditions.push(`a.attendance_date <= $${paramIndex}`);
      params.push(filter.endDate.trim());
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Total records
    const countSql = `
      SELECT COUNT(*) as total
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE ${whereClause}
    `;
    const countRes = await this.db.queryOne<{ total: string }>(countSql, params);
    const recordsTotal = countRes ? parseInt(countRes.total, 10) : 0;

    // Fetch records
    const dataSql = `
      SELECT 
        a.id,
        a.user_id AS "userId",
        a.site_id AS "siteId",
        s.name AS "siteName",
        u.full_name AS "personilName",
        u.division AS "division",
        u.photo_key AS "userAvatar",
        a.attendance_date AS "date",
        a.status_type AS "statusType",
        a.shift_name AS "shiftName",
        COALESCE(a.early_departure_minutes, 0) AS "earlyDepartureMinutes",
        COALESCE(a.approval_status, 'APPROVED') AS "approvalStatus",
        a.correction_notes AS "correctionNotes",
        a.clock_in_at AS "clockInTime",
        ST_Y(a.clock_in_coordinates::geometry) AS "clockInLatitude",
        ST_X(a.clock_in_coordinates::geometry) AS "clockInLongitude",
        a.clock_in_photo_key AS "clockInPhotoUrl",
        a.clock_in_distance_meters AS "clockInDistanceMeters",
        a.is_late AS "isLate",
        a.late_minutes AS "lateMinutes",
        a.clock_out_at AS "clockOutTime",
        ST_Y(a.clock_out_coordinates::geometry) AS "clockOutLatitude",
        ST_X(a.clock_out_coordinates::geometry) AS "clockOutLongitude",
        a.clock_out_photo_key AS "clockOutPhotoUrl",
        a.clock_out_distance_meters AS "clockOutDistanceMeters",
        s.geofence_radius_meters AS "geofenceRadiusMeters",
        ST_Y(s.coordinates::geometry) AS "siteLatitude",
        ST_X(s.coordinates::geometry) AS "siteLongitude"
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE ${whereClause}
      ORDER BY a.clock_in_at DESC, a.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const dataParams = [...params, limit, offset];
    const rows = await this.db.query<any>(dataSql, dataParams);

    const items: AttendanceRecordItem[] = rows.map((r) => {
      const isLeave = Number(r.statusType) === 3;
      const clockInDate = r.clockInTime
        ? new Date(r.clockInTime)
        : buildZonedInstant(
            typeof r.date === 'string' ? r.date : getLocalDateStr(new Date(r.date), DEFAULT_TIMEZONE),
            '00:00:00',
            DEFAULT_TIMEZONE,
          );
      const clockOutDate = r.clockOutTime ? new Date(r.clockOutTime) : null;
      const geofenceRadius = Number(r.geofenceRadiusMeters) || 100;

      const clockInDist = r.clockInDistanceMeters !== null ? Number(r.clockInDistanceMeters) : null;
      const clockInWithinGeofence = clockInDist !== null ? clockInDist <= geofenceRadius : true;

      const clockOutDist = r.clockOutDistanceMeters !== null ? Number(r.clockOutDistanceMeters) : null;
      const clockOutWithinGeofence = clockOutDist !== null ? clockOutDist <= geofenceRadius : null;

      const lateMins = Number(r.lateMinutes) || 0;
      const isLate = Boolean(r.isLate) || lateMins > 0;

      const isClockedOut = Boolean(r.clockOutTime);
      const isLupaAbsenPulang = !isLeave && !isClockedOut && (new Date().getTime() - clockInDate.getTime()) > 16 * 60 * 60 * 1000;

      return {
        id: r.id,
        siteName: r.siteName,
        division: r.division,
        personilName: r.personilName,
        userAvatar: r.userAvatar || null,
        statusType: Number(r.statusType) || 1,
        shiftName: r.shiftName || null,
        approvalStatus: r.approvalStatus || 'APPROVED',
        correctionNotes: r.correctionNotes || null,
        earlyDepartureMinutes: Number(r.earlyDepartureMinutes || 0),
        clockInAt: r.clockInTime ? clockInDate.toISOString() : null,
        clockInDateStr: this.formatIndonesianDate(clockInDate),
        clockInTimeStr: isLeave && !r.clockInTime ? '-' : this.formatTime(clockInDate),
        isLate,
        lateText: isLate ? this.formatLateDuration(lateMins) : null,
        clockInWithinGeofence,
        clockInLatitude: r.clockInLatitude ? Number(r.clockInLatitude) : null,
        clockInLongitude: r.clockInLongitude ? Number(r.clockInLongitude) : null,
        clockInPhotoUrl: normalizePhotoUrl(r.clockInPhotoUrl),
        clockInDistanceMeters: clockInDist,
        isClockedOut,
        isLupaAbsenPulang,
        clockOutAt: clockOutDate ? clockOutDate.toISOString() : null,
        clockOutDateStr: clockOutDate ? this.formatIndonesianDate(clockOutDate) : null,
        clockOutTimeStr: clockOutDate ? this.formatTime(clockOutDate) : null,
        clockOutWithinGeofence,
        clockOutLatitude: r.clockOutLatitude ? Number(r.clockOutLatitude) : null,
        clockOutLongitude: r.clockOutLongitude ? Number(r.clockOutLongitude) : null,
        clockOutPhotoUrl: normalizePhotoUrl(r.clockOutPhotoUrl),
        clockOutDistanceMeters: clockOutDist,
        siteLatitude: r.siteLatitude ? Number(r.siteLatitude) : null,
        siteLongitude: r.siteLongitude ? Number(r.siteLongitude) : null,
      };
    });

    return {
      draw: 1,
      recordsTotal,
      recordsFiltered: recordsTotal,
      data: items,
    };
  }

  /**
   * 100% Parity Detail Absen (patroli.site/detail-absen.php)
   */
  async getAttendanceDetail(id: string): Promise<AttendanceDetailResponse> {
    const sql = `
      SELECT 
        a.id,
        a.user_id AS "userId",
        u.full_name AS "personilName",
        u.photo_key AS "userAvatar",
        u.division AS "division",
        s.name AS "siteName",
        a.attendance_date AS "date",
        a.status_type AS "statusType",
        a.shift_name AS "shiftName",
        COALESCE(a.early_departure_minutes, 0) AS "earlyDepartureMinutes",
        COALESCE(a.approval_status, 'APPROVED') AS "approvalStatus",
        a.correction_notes AS "correctionNotes",
        a.clock_in_at AS "clockInTime",
        ST_Y(a.clock_in_coordinates::geometry) AS "clockInLatitude",
        ST_X(a.clock_in_coordinates::geometry) AS "clockInLongitude",
        a.clock_in_photo_key AS "clockInPhotoUrl",
        a.clock_in_distance_meters AS "clockInDistanceMeters",
        a.is_late AS "isLate",
        a.late_minutes AS "lateMinutes",
        a.clock_out_at AS "clockOutTime",
        ST_Y(a.clock_out_coordinates::geometry) AS "clockOutLatitude",
        ST_X(a.clock_out_coordinates::geometry) AS "clockOutLongitude",
        a.clock_out_photo_key AS "clockOutPhotoUrl",
        a.clock_out_distance_meters AS "clockOutDistanceMeters",
        s.geofence_radius_meters AS "geofenceRadiusMeters",
        ST_Y(s.coordinates::geometry) AS "siteLatitude",
        ST_X(s.coordinates::geometry) AS "siteLongitude"
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN sites s ON a.site_id = s.id
      WHERE a.id = $1
      LIMIT 1
    `;

    const row = await this.db.queryOne<any>(sql, [id]);
    if (!row) {
      throw new NotFoundException(`Data absensi dengan ID ${id} tidak ditemukan`);
    }

    const clockInDate = row.clockInTime ? new Date(row.clockInTime) : null;
    const clockOutDate = row.clockOutTime ? new Date(row.clockOutTime) : null;

    const clockInDateFull = clockInDate
      ? `${this.formatIndonesianDate(clockInDate)} | ${this.formatTime(clockInDate)}`
      : `${this.formatIndonesianDate(buildZonedInstant(typeof row.date === 'string' ? row.date : getLocalDateStr(new Date(row.date), DEFAULT_TIMEZONE), '00:00:00', DEFAULT_TIMEZONE))} | -`;
    const clockOutDateFull = clockOutDate
      ? `${this.formatIndonesianDate(clockOutDate)} | ${this.formatTime(clockOutDate)}`
      : 'Belum Absen Pulang';

    const siteLat = Number(row.siteLatitude) || -6.2088;
    const siteLon = Number(row.siteLongitude) || 106.8456;

    const clockInLat = row.clockInLatitude ? Number(row.clockInLatitude) : siteLat;
    const clockInLon = row.clockInLongitude ? Number(row.clockInLongitude) : siteLon;

    const clockOutLat = row.clockOutLatitude ? Number(row.clockOutLatitude) : 0;
    const clockOutLon = row.clockOutLongitude ? Number(row.clockOutLongitude) : 0;

    const locationsIn = [
      {
        lat: clockInLat,
        lon: clockInLon,
        label: `Lokasi absen masuk ${row.personilName}`,
        personilName: row.personilName,
      },
      {
        lat: siteLat,
        lon: siteLon,
        label: 'Lokasi Area / Site',
      },
    ];

    const locationsOut = [
      {
        lat: clockOutLat,
        lon: clockOutLon,
        label: `Lokasi absen pulang ${row.personilName}`,
        personilName: row.personilName,
      },
      {
        lat: siteLat,
        lon: siteLon,
        label: 'Lokasi Area / Site',
      },
    ];

    const distIn = row.clockInDistanceMeters !== null && row.clockInDistanceMeters !== undefined ? Number(row.clockInDistanceMeters) : null;
    const distOut = row.clockOutDistanceMeters !== null && row.clockOutDistanceMeters !== undefined ? Number(row.clockOutDistanceMeters) : null;
    const radius = Number(row.geofenceRadiusMeters) || 100;
    const lateMins = Number(row.lateMinutes || 0);
    const isLate = Boolean(row.isLate) || lateMins > 0;

    return {
      id: row.id,
      userId: row.userId,
      personilName: row.personilName,
      siteName: row.siteName,
      division: row.division,
      userAvatar: row.userAvatar || null,
      shiftName: row.shiftName || null,
      approvalStatus: row.approvalStatus || 'APPROVED',
      correctionNotes: row.correctionNotes || null,
      isClockedOut: Boolean(clockOutDate),
      isLate,
      lateText: isLate ? this.formatLateDuration(lateMins) : null,
      earlyDepartureMinutes: Number(row.earlyDepartureMinutes || 0),
      clockInWithinGeofence: distIn !== null ? distIn <= radius : true,
      clockOutWithinGeofence: distOut !== null ? distOut <= radius : null,
      clockInAt: clockInDate ? clockInDate.toISOString() : null,
      clockOutAt: clockOutDate ? clockOutDate.toISOString() : null,
      clockInDateFull,
      clockOutDateFull,
      clockInPhotoUrl: normalizePhotoUrl(row.clockInPhotoUrl),
      clockOutPhotoUrl: normalizePhotoUrl(row.clockOutPhotoUrl),
      locationsIn,
      locationsOut,
      distanceInMeters: distIn,
      distanceOutMeters: distOut,
    };
  }

  /**
   * 100% Parity Load Personil Filter Dropdown (patroli.site/get_absen.php)
   */
  async getPersonilOptions(siteName?: string, division?: string): Promise<AttendancePersonilOption[]> {
    const conditions: string[] = ['u.is_active = true'];
    const params: any[] = [];
    let pIdx = 1;

    if (siteName && siteName.trim()) {
      conditions.push(`s.name ILIKE $${pIdx}`);
      params.push(`%${siteName.trim()}%`);
      pIdx++;
    }

    if (division && division.trim()) {
      conditions.push(`u.division ILIKE $${pIdx}`);
      params.push(`%${division.trim()}%`);
      pIdx++;
    }

    const sql = `
      SELECT DISTINCT
        u.id,
        u.full_name AS "name",
        u.division,
        COALESCE(s.name, '') AS "siteName"
      FROM users u
      LEFT JOIN user_site_assignments usa ON u.id = usa.user_id
      LEFT JOIN sites s ON usa.site_id = s.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY u.full_name ASC
    `;

    const rows = await this.db.query<any>(sql, params);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      division: r.division,
      siteName: r.siteName,
    }));
  }

  /**
   * SOP-05: Supervisor/HR Attendance Correction (recalculates late_minutes, duration, overtime, early_departure)
   */
  async correctAttendance(id: string, adminUserId: string, dto: CorrectAttendanceDto): Promise<Attendance> {
    const existing = await this.db.queryOne<any>(
      `SELECT a.*, u.division, u.role, u.security_rank, u.default_shift, u.working_hours_per_day,
              s.geofence_radius_meters, s.shift_pagi_in, s.shift_pagi_out,
              s.shift_siang_in, s.shift_siang_out, s.shift_malam_in, s.shift_malam_out,
              s.shift_staff_in, s.shift_staff_out, s.shift_chief_in, s.shift_chief_out
       FROM attendances a
       JOIN users u ON a.user_id = u.id
       JOIN sites s ON a.site_id = s.id
       WHERE a.id = $1`,
      [id],
    );
    if (!existing) {
      throw new NotFoundException(`Data absensi dengan ID ${id} tidak ditemukan`);
    }

    const newClockIn = dto.clockInAt !== undefined
      ? (dto.clockInAt ? new Date(dto.clockInAt) : null)
      : (existing.clock_in_at ? new Date(existing.clock_in_at) : null);
    const newClockOut = dto.clockOutAt !== undefined
      ? (dto.clockOutAt ? new Date(dto.clockOutAt) : null)
      : (existing.clock_out_at ? new Date(existing.clock_out_at) : null);

    const siteShifts = newClockIn ? await this.loadDynamicShiftsForSite(existing.site_id) : [];
    const policy = newClockIn
      ? this.resolveShiftPolicy(existing, { ...existing, shifts: siteShifts }, newClockIn)
      : { shiftName: existing.shift_name || 'Shift Pagi (07:00 - 15:00)', shiftStartTime: existing.shift_pagi_in || '07:00:00', shiftEndTime: existing.shift_pagi_out || '15:00:00' };
    const shiftName = dto.shiftName || policy.shiftName;

    const lateMinutes = newClockIn
      ? this.calculateLateMinutes(newClockIn, policy.shiftStartTime, 15, shiftName)
      : 0;
    const isLate = lateMinutes > 0;

    let durationMinutes = Number(existing.work_duration_minutes || 0);
    let overtimeMinutes = Number(existing.overtime_minutes || 0);
    let earlyDepartureMinutes = Number(existing.early_departure_minutes || 0);
    if (newClockIn && newClockOut) {
      const calc = this.calculateWorkingHours(newClockIn, newClockOut, Number(existing.working_hours_per_day) || 8);
      durationMinutes = calc.durationMinutes;
      overtimeMinutes = calc.overtimeMinutes;
      earlyDepartureMinutes = this.calculateEarlyDepartureMinutes(
        newClockIn,
        newClockOut,
        policy.shiftStartTime,
        policy.shiftEndTime,
      );
    }

    const statusType = dto.statusType ?? (newClockOut ? 2 : (newClockIn ? 1 : existing.status_type));

    const updated = await this.db.queryOne<any>(
      `UPDATE attendances
       SET clock_in_at = $2,
           clock_out_at = $3,
           shift_name = $4,
           status_type = $5,
           is_late = $6,
           late_minutes = $7,
           work_duration_minutes = $8,
           overtime_minutes = $9,
           early_departure_minutes = $10,
           approval_status = 'APPROVED',
           corrected_by = $11,
           corrected_at = NOW(),
           correction_notes = $12
       WHERE id = $1
       RETURNING id, user_id AS "userId", site_id AS "siteId", attendance_date AS "date",
         status_type AS "statusType", shift_name AS "shiftName",
         clock_in_at AS "clockInTime", clock_out_at AS "clockOutTime",
         clock_in_distance_meters AS "clockInDistanceMeters", clock_out_distance_meters AS "clockOutDistanceMeters",
         is_late AS "isLate", late_minutes AS "lateMinutes",
         early_departure_minutes AS "earlyDepartureMinutes",
         work_duration_minutes AS "workDurationMinutes", overtime_minutes AS "overtimeMinutes",
         reason AS "leaveReason", notes, created_at AS "createdAt"`,
      [
        id,
        newClockIn,
        newClockOut,
        shiftName,
        statusType,
        isLate,
        lateMinutes,
        durationMinutes,
        overtimeMinutes,
        earlyDepartureMinutes,
        adminUserId,
        dto.correctionNotes,
      ],
    );

    return this.mapRowToAttendance({
      ...updated,
      division: existing.division,
      geofenceRadiusMeters: existing.geofence_radius_meters || 100,
    });
  }

  /**
   * SOP-05: Supervisor/HR Leave Approval
   */
  async approveLeave(id: string, adminUserId: string, dto: ApproveLeaveDto): Promise<{ id: string; approvalStatus: string }> {
    const updated = await this.db.queryOne<any>(
      `UPDATE attendances
       SET approval_status = $2,
           corrected_by = $3,
           corrected_at = NOW(),
           correction_notes = COALESCE($4, correction_notes)
       WHERE id = $1
       RETURNING id, approval_status AS "approvalStatus"`,
      [id, dto.approvalStatus, adminUserId, dto.correctionNotes || null],
    );
    if (!updated) {
      throw new NotFoundException(`Data izin/absensi dengan ID ${id} tidak ditemukan`);
    }
    return updated;
  }
}

