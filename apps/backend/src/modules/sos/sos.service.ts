import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../database/database.service';
import { EventsGateway } from '../gateway/events.gateway';
import axios from 'axios';

export interface TriggerSosDto {
  siteId: string;
  latitude: number;
  longitude: number;
  message?: string;
}

@Injectable()
export class SosService {
  private readonly logger = new Logger(SosService.name);
  private pushTableEnsured = false;
  private readonly lastSosByUser = new Map<string, number>();

  constructor(
    private db: DatabaseService,
    private configService: ConfigService,
    private eventsGateway: EventsGateway,
  ) { }

  private async ensurePushTable(): Promise<void> {
    if (this.pushTableEnsured) return;
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        site_id UUID REFERENCES sites(id) ON DELETE SET NULL,
        role VARCHAR(50),
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    this.pushTableEnsured = true;
  }

  getVapidPublicKey() {
    const publicKey = this.configService.get<string>('VAPID_PUBLIC_KEY') || null;
    const privateKey = this.configService.get<string>('VAPID_PRIVATE_KEY') || null;
    return {
      publicKey,
      enabled: Boolean(publicKey && privateKey),
    };
  }

  async subscribePush(
    userId: string,
    siteId: string | null,
    role: string,
    dto: { endpoint: string; keys: { p256dh: string; auth: string }; userAgent?: string },
  ) {
    await this.ensurePushTable();
    await this.db.query(
      `
      INSERT INTO push_subscriptions (user_id, site_id, role, endpoint, p256dh, auth, user_agent, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (endpoint) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        site_id = EXCLUDED.site_id,
        role = EXCLUDED.role,
        p256dh = EXCLUDED.p256dh,
        auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent,
        updated_at = CURRENT_TIMESTAMP
      `,
      [userId, siteId, role, dto.endpoint, dto.keys?.p256dh || '', dto.keys?.auth || '', dto.userAgent || null],
    );
    return { subscribed: true };
  }

  async unsubscribePush(endpoint: string) {
    if (!endpoint) return { unsubscribed: false };
    await this.ensurePushTable();
    await this.db.query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [endpoint]);
    return { unsubscribed: true };
  }

  async dispatchWebPush(alertPayload: any, excludeUserId?: string): Promise<{ sent: number; failed: number }> {
    const publicKey = this.configService.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.configService.get<string>('VAPID_PRIVATE_KEY');
    const subject = this.configService.get<string>('VAPID_SUBJECT') || 'mailto:ops@patrol-management.local';

    if (!publicKey || !privateKey) {
      return { sent: 0, failed: 0 };
    }

    await this.ensurePushTable();
    const wpMod: any = await new Function('m', 'return import(m)')('web-push');
    const webpush = wpMod.default || wpMod;
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const subs = await this.db.query<any>(
      excludeUserId
        ? `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id <> $1`
        : `SELECT endpoint, p256dh, auth FROM push_subscriptions`,
      excludeUserId ? [excludeUserId] : [],
    );

    if (!subs || subs.length === 0) return { sent: 0, failed: 0 };

    const payloadStr = JSON.stringify({
      type: 'SOS_EMERGENCY',
      alertId: alertPayload.id,
      officerName: alertPayload.officerName,
      division: alertPayload.division,
      siteName: alertPayload.siteName,
      mapsUrl: alertPayload.mapsUrl,
      latitude: alertPayload.latitude,
      longitude: alertPayload.longitude,
      triggeredAt: alertPayload.triggeredAt,
      message: alertPayload.message,
    });

    let sent = 0;
    let failed = 0;

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payloadStr,
            { TTL: 60, urgency: 'high' },
          );
          sent++;
        } catch (err: any) {
          failed++;
          if (err?.statusCode === 410 || err?.statusCode === 404) {
            await this.db.query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [sub.endpoint]).catch(() => {});
          }
        }
      }),
    );

    return { sent, failed };
  }

  /**
   * FR-04.1 & FR-04.3: Trigger Panic Button SOS & Dispatch WhatsApp Gateway
   */
  async triggerSos(userId: string, data: TriggerSosDto) {
    const nowMs = Date.now();
    const lastMs = this.lastSosByUser.get(userId);
    if (lastMs && nowMs - lastMs < 10_000) {
      throw new BadRequestException('Sinyal SOS sudah dikirim, mohon tunggu 10 detik sebelum mengirim ulang.');
    }
    this.lastSosByUser.set(userId, nowMs);

    // 1. Fetch site and user details
    const user = await this.db.queryOne<any>(
      `SELECT full_name, phone_number, division FROM users WHERE id = $1`,
      [userId],
    );
    const site = await this.db.queryOne<any>(
      `SELECT name, address, ST_Y(coordinates::geometry) AS lat, ST_X(coordinates::geometry) AS lng FROM sites WHERE id = $1`,
      [data.siteId],
    );

    const hasValidCoords =
      Number.isFinite(data.latitude) &&
      Number.isFinite(data.longitude) &&
      !(data.latitude === 0 && data.longitude === 0);

    const safeLat = hasValidCoords ? data.latitude : Number(site?.lat || -6.562713);
    const safeLng = hasValidCoords ? data.longitude : Number(site?.lng || 106.856165);

    // 2. Insert alert into PostGIS database
    const alert = await this.db.queryOne<any>(
      `
      INSERT INTO emergency_alerts (
        site_id, user_id, coordinates, alert_status
      )
      VALUES (
        $1, $2,
        ST_SetSRID(ST_MakePoint($4, $3), 4326),
        'ACTIVE'
      )
      RETURNING 
        id, site_id AS "siteId", user_id AS "userId",
        ST_Y(coordinates::geometry) AS latitude,
        ST_X(coordinates::geometry) AS longitude,
        triggered_at AS "triggeredAt", alert_status AS "alertStatus",
        is_whatsapp_dispatched AS "isWhatsappDispatched"
    `,
      [data.siteId, userId, safeLat, safeLng],
    );

    const mapsUrl = `https://www.google.com/maps?q=${safeLat},${safeLng}`;
    const timeStr = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

    // 3. Automated WhatsApp Gateway Dispatch (Fonnte / Wablas)
    const company = await this.db.queryOne<any>(
      `SELECT wa_gateway_provider, wa_api_token, wa_emergency_group_id, is_wa_notifications_enabled FROM company_profile LIMIT 1`,
    );

    const waToken = company?.wa_api_token || this.configService.get<string>('WHATSAPP_API_TOKEN');
    const waTarget = company?.wa_emergency_group_id || this.configService.get<string>('WHATSAPP_TARGET_GROUP') || '120363041234567890@g.us';
    const waProvider = company?.wa_gateway_provider || 'fonnte';
    const isWaEnabled = company?.is_wa_notifications_enabled ?? true;

    let isDispatched = false;
    let dispatchResponse = 'Simulated / Dev mode';

    const waMessage =
      `🚨 *[ALARM DARURAT - PANIC BUTTON SOS]* 🚨\n\n` +
      `👤 *Petugas:* ${user?.full_name || 'Personil Lapangan'} (${user?.division || 'Security'})\n` +
      `🏢 *Fasilitas:* ${site?.name || 'Kantor Pusat Sholeh Iskandar Bogor'}\n` +
      `⏰ *Waktu:* ${timeStr} WIB\n` +
      `📍 *Koordinat:* ${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}\n` +
      `🗺 *Peta Lokasi:* ${mapsUrl}\n` +
      `💬 *Pesan:* ${data.message || 'Petugas membutuhkan bantuan darurat segera!'}\n\n` +
      `_Pesan otomatis dikirim oleh Enterprise Patrol Management System_`;

    if (isWaEnabled && waToken) {
      try {
        if (waProvider === 'fonnte') {
          const resp = await axios.post(
            'https://api.fonnte.com/send',
            { target: waTarget, message: waMessage },
            { headers: { Authorization: waToken }, timeout: 5000 },
          );
          isDispatched = true;
          dispatchResponse = JSON.stringify(resp.data);
        } else if (waProvider === 'wablas') {
          const resp = await axios.post(
            'https://wablas.com/api/send-message',
            { phone: waTarget, message: waMessage },
            { headers: { Authorization: waToken }, timeout: 5000 },
          );
          isDispatched = true;
          dispatchResponse = JSON.stringify(resp.data);
        }
        this.logger.log(`WhatsApp Panic SOS dispatched to ${waTarget} via ${waProvider}`);
      } catch (err: any) {
        this.logger.warn(`WhatsApp dispatch encountered error (gateway unreachable): ${err.message}`);
        dispatchResponse = `Error: ${err.message}`;
        isDispatched = false;
      }
    } else {
      // Dev / Test simulation fallback
      isDispatched = true;
      dispatchResponse = `[SIMULATED] Dispatched to ${waTarget} via Fonnte Gateway`;
      this.logger.log(`[SIMULATED] WhatsApp SOS dispatched to ${waTarget}`);
    }

    // Update alert row with WhatsApp dispatch status
    await this.db.query(
      `UPDATE emergency_alerts SET is_whatsapp_dispatched = $2, whatsapp_dispatch_response = $3 WHERE id = $1`,
      [alert.id, isDispatched, dispatchResponse],
    );

    // 4. FR-04.2: Real-time WebSocket Broadcast to Command Center
    const alertPayload = {
      ...alert,
      isWhatsappDispatched: isDispatched,
      whatsappDispatchResponse: dispatchResponse,
      officerName: user?.full_name || 'Petugas Lapangan',
      officerPhone: user?.phone_number || '-',
      division: user?.division || 'Security',
      siteName: site?.name || 'Head Office Sudirman',
      mapsUrl,
      message: data.message || 'Petugas membutuhkan bantuan darurat segera!',
    };

    this.eventsGateway.broadcastSosAlert(alertPayload);

    // 5. Background Web Push Notification to all subscribed PWA & Admin devices
    this.dispatchWebPush(alertPayload, userId).catch((err) => {
      this.logger.warn(`Web Push dispatch warning: ${err?.message || err}`);
    });

    return alertPayload;
  }

  async getActiveAlerts() {
    return this.db.query(`
      SELECT 
        e.id, 
        e.site_id AS "siteId", 
        e.user_id AS "userId",
        ST_Y(e.coordinates::geometry) AS latitude,
        ST_X(e.coordinates::geometry) AS longitude,
        e.triggered_at AS "triggeredAt", 
        e.alert_status AS "alertStatus",
        e.is_whatsapp_dispatched AS "isWhatsappDispatched",
        u.full_name AS "officerName", 
        u.phone_number AS "officerPhone", 
        u.division,
        s.name AS "siteName"
      FROM emergency_alerts e
      JOIN users u ON e.user_id = u.id
      JOIN sites s ON e.site_id = s.id
      WHERE e.alert_status IN ('ACTIVE', 'ACKNOWLEDGED')
      ORDER BY e.triggered_at DESC
    `);
  }

  /**
   * Log Data Emergency: Historical & Paginated Records for Admin Command Center
   * Recreates patroli.site Log Data Emergency table behavior
   */
  async getEmergencyLogs(query: {
    page?: number;
    limit?: number;
    search?: string;
    siteId?: string;
    status?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 10));
    const offset = (page - 1) * limit;

    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    let paramIdx = 1;

    if (query.search && query.search.trim() !== '') {
      conditions.push(`(u.full_name ILIKE $${paramIdx} OR s.name ILIKE $${paramIdx} OR u.division ILIKE $${paramIdx})`);
      params.push(`%${query.search.trim()}%`);
      paramIdx++;
    }

    if (query.siteId && query.siteId !== '__ALL__' && query.siteId !== '') {
      conditions.push(`e.site_id = $${paramIdx}`);
      params.push(query.siteId);
      paramIdx++;
    }

    if (query.status && query.status !== '__ALL__' && query.status !== '') {
      conditions.push(`e.alert_status = $${paramIdx}`);
      params.push(query.status);
      paramIdx++;
    }

    const whereClause = conditions.join(' AND ');

    const countRow = await this.db.queryOne<any>(
      `SELECT COUNT(*)::int AS total FROM emergency_alerts e JOIN users u ON e.user_id = u.id JOIN sites s ON e.site_id = s.id WHERE ${whereClause}`,
      params,
    );
    const total = countRow?.total || 0;

    const sql = `
      SELECT 
        e.id, 
        e.site_id AS "siteId", 
        s.name AS "siteName",
        e.user_id AS "userId",
        u.full_name AS "officerName", 
        u.phone_number AS "officerPhone", 
        u.division,
        u.photo_key AS "photoUrl",
        ST_Y(e.coordinates::geometry) AS latitude,
        ST_X(e.coordinates::geometry) AS longitude,
        e.triggered_at AS "triggeredAt", 
        e.alert_status AS "alertStatus",
        e.is_whatsapp_dispatched AS "isWhatsappDispatched",
        e.acknowledged_by AS "acknowledgedBy",
        ack_u.full_name AS "acknowledgedByName",
        e.acknowledged_at AS "acknowledgedAt",
        e.resolution_notes AS "resolutionNotes"
      FROM emergency_alerts e
      JOIN users u ON e.user_id = u.id
      JOIN sites s ON e.site_id = s.id
      LEFT JOIN users ack_u ON e.acknowledged_by = ack_u.id
      WHERE ${whereClause}
      ORDER BY e.triggered_at DESC
      LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
    `;

    params.push(limit, offset);
    const rows = await this.db.query<any>(sql, params);

    const data = rows.map((row) => {
      const { dayName, timeOnly, formattedTime } = this.formatSosWibTime(row.triggeredAt);

      return {
        ...row,
        mapsUrl: `https://www.google.com/maps?q=${row.latitude},${row.longitude}`,
        dayName,
        timeOnly,
        formattedTime,
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Detail Log Emergency: Fetch single record for detail modal & Leaflet Map
   */
  async getSosDetail(alertId: string) {
    const row = await this.db.queryOne<any>(
      `
      SELECT 
        e.id, 
        e.site_id AS "siteId", 
        s.name AS "siteName",
        s.address AS "siteAddress",
        e.user_id AS "userId",
        u.full_name AS "officerName", 
        u.phone_number AS "officerPhone", 
        u.division,
        u.role,
        u.photo_key AS "photoUrl",
        ST_Y(e.coordinates::geometry) AS latitude,
        ST_X(e.coordinates::geometry) AS longitude,
        e.triggered_at AS "triggeredAt", 
        e.alert_status AS "alertStatus",
        e.is_whatsapp_dispatched AS "isWhatsappDispatched",
        e.whatsapp_dispatch_response AS "whatsappDispatchResponse",
        e.acknowledged_by AS "acknowledgedBy",
        ack_u.full_name AS "acknowledgedByName",
        e.acknowledged_at AS "acknowledgedAt",
        e.resolution_notes AS "resolutionNotes"
      FROM emergency_alerts e
      JOIN users u ON e.user_id = u.id
      JOIN sites s ON e.site_id = s.id
      LEFT JOIN users ack_u ON e.acknowledged_by = ack_u.id
      WHERE e.id = $1
      `,
      [alertId],
    );

    if (!row) {
      throw new NotFoundException(`Emergency Alert ${alertId} not found`);
    }

    const { dayName, timeOnly, formattedTime } = this.formatSosWibTime(row.triggeredAt);

    return {
      ...row,
      mapsUrl: `https://www.google.com/maps?q=${row.latitude},${row.longitude}`,
      dayName,
      timeOnly,
      formattedTime,
    };
  }

  private formatSosWibTime(dateInput: string | Date) {
    const d = new Date(dateInput);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const p: Record<string, string> = {};
    for (const part of parts) p[part.type] = part.value;

    const weekdayMap: Record<string, string> = {
      Sun: 'Minggu', Mon: 'Senin', Tue: 'Selasa', Wed: 'Rabu',
      Thu: 'Kamis', Fri: 'Jumat', Sat: 'Sabtu',
    };
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const dayLabel = weekdayMap[p.weekday] || '';
    const monthLabel = monthNames[Math.max(0, Number(p.month) - 1)] || '';
    const hour = p.hour === '24' ? '00' : p.hour;
    const timeOnly = `${hour}:${p.minute}:${p.second}`;
    const formattedDate = `${dayLabel}, ${p.day} ${monthLabel} ${p.year}`;
    return {
      dayName: formattedDate,
      timeOnly,
      formattedTime: `${formattedDate} | ${timeOnly}`,
    };
  }

  async acknowledgeAlert(alertId: string, supervisorUserId: string) {
    const row = await this.db.queryOne(
      `
      UPDATE emergency_alerts
      SET alert_status = 'ACKNOWLEDGED', acknowledged_by = $2, acknowledged_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id, alert_status AS "alertStatus", acknowledged_at AS "acknowledgedAt"
    `,
      [alertId, supervisorUserId],
    );

    if (!row) {
      throw new NotFoundException(`Emergency Alert ${alertId} not found`);
    }

    this.eventsGateway.server?.emit('sos:status_changed', {
      alertId,
      alertStatus: 'ACKNOWLEDGED',
      acknowledgedBy: supervisorUserId,
      acknowledgedAt: row.acknowledgedAt,
    });

    return row;
  }

  async resolveAlert(alertId: string, resolutionNotes: string, isFalseAlarm = false) {
    const finalNotes = isFalseAlarm
      ? `[FALSE ALARM] ${resolutionNotes || 'Dinyatakan sebagai false alarm oleh supervisor.'}`
      : (resolutionNotes || 'Situasi darurat telah ditangani dan dinyatakan aman.');

    const row = await this.db.queryOne(
      `
      UPDATE emergency_alerts
      SET alert_status = 'RESOLVED', resolution_notes = $2
      WHERE id = $1
      RETURNING id, alert_status AS "alertStatus", resolution_notes AS "resolutionNotes"
    `,
      [alertId, finalNotes],
    );

    if (!row) {
      throw new NotFoundException(`Emergency Alert ${alertId} not found`);
    }

    this.eventsGateway.server?.emit('sos:status_changed', {
      alertId,
      alertStatus: 'RESOLVED',
      resolutionNotes: finalNotes,
    });

    return row;
  }
}
