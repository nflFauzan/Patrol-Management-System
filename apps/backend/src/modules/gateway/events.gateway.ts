import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  LIVE_TRACKING_EVENTS,
  OfficerLocationInput,
  OfficerLocationPayload,
  OfficerPresencePayload,
  UserRole,
} from '@patrol/types';
import { DatabaseService } from '../../database/database.service';
import { LiveTrackingService } from './live-tracking.service';

interface SocketUserContext {
  id: string;
  username: string;
  fullName: string;
  role: string;
  division: string;
  siteId: string | null;
}

const MONITOR_ROLES = new Set<string>([
  UserRole.ADMIN_SUPER,
  UserRole.OPS_MANAGER,
  UserRole.SITE_SUPERVISOR,
  UserRole.ADMIN_AREA,
  'HRD_PAYROLL',
  'SUPER_ADMIN',
]);

@WebSocketGateway({
  cors: {
    origin: (origin, callback) => {
      const configured = process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
        : [];
      if (
        !origin ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        configured.includes('*') ||
        configured.includes(origin) ||
        configured.length === 0
      ) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by WebSocket CORS'), false);
    },
    credentials: true,
  },
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(EventsGateway.name);
  private readonly activeTrackingOfficers = new Set<string>();

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly db: DatabaseService,
    private readonly liveTrackingService: LiveTrackingService,
  ) {}

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const headerAuth = client.handshake.headers?.authorization;
    if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
      return headerAuth.slice(7).trim();
    }
    return null;
  }

  private isMonitorRole(role?: string): boolean {
    return Boolean(role && MONITOR_ROLES.has(role));
  }

  async handleConnection(client: Socket) {
    const token = this.extractToken(client);
    if (!token) {
      this.logger.warn(`WebSocket rejected (missing JWT): ${client.id}`);
      client.disconnect(true);
      return;
    }

    try {
      const secret =
        this.configService.get<string>('JWT_ACCESS_SECRET') ||
        this.configService.get<string>('JWT_SECRET') ||
        'super_secret_patrol_access_jwt_key_2026_xyz!';
      const payload = this.jwtService.verify<{ sub: string }>(token, { secret });

      const userRow = await this.db.queryOne<any>(
        `SELECT u.id, u.username, u.full_name, u.role, u.division, u.is_active,
                (SELECT usa.site_id FROM user_site_assignments usa WHERE usa.user_id = u.id LIMIT 1) AS site_id
         FROM users u
         WHERE u.id = $1`,
        [payload.sub],
      );

      if (!userRow || userRow.is_active === false) {
        this.logger.warn(`WebSocket rejected (inactive/unknown user): ${client.id}`);
        client.disconnect(true);
        return;
      }

      const userCtx: SocketUserContext = {
        id: userRow.id,
        username: userRow.username,
        fullName: userRow.full_name || userRow.username,
        role: userRow.role,
        division: userRow.division || 'SECURITY',
        siteId: userRow.site_id || null,
      };

      client.data.user = userCtx;
      if (userCtx.siteId) {
        client.join(`site_${userCtx.siteId}`);
      }
      this.logger.log(`WebSocket authenticated: ${userCtx.username} (${userCtx.role}) [${client.id}]`);
    } catch (err: any) {
      this.logger.warn(`WebSocket rejected (invalid JWT): ${err.message}`);
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const user: SocketUserContext | undefined = client.data?.user;
    if (user && this.activeTrackingOfficers.has(user.id)) {
      this.activeTrackingOfficers.delete(user.id);
      await this.liveTrackingService.removeOfficer(user.id);
      const offlinePayload: OfficerPresencePayload = {
        officerId: user.id,
        fullName: user.fullName,
        division: this.liveTrackingService.normalizeDivision(user.division),
        siteId: user.siteId || undefined,
        timestamp: new Date().toISOString(),
      };
      this.emitToTrackingMonitors(user.siteId, LIVE_TRACKING_EVENTS.OFFICER_OFFLINE, offlinePayload);
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  private emitToTrackingMonitors(siteId: string | null | undefined, event: string, data: any) {
    this.server?.to('tracking_global').emit(event, data);
    if (siteId) {
      this.server?.to(`tracking_site_${siteId}`).emit(event, data);
    }
  }

  @SubscribeMessage(LIVE_TRACKING_EVENTS.JOIN_TRACKING)
  async handleJoinTracking(
    @ConnectedSocket() client: Socket,
    @MessageBody() body?: { siteId?: string },
  ) {
    const user: SocketUserContext | undefined = client.data?.user;
    if (!user || !this.isMonitorRole(user.role)) {
      return { ok: false, error: 'Unauthorized for tracking monitor' };
    }

    const room = body?.siteId ? `tracking_site_${body.siteId}` : 'tracking_global';
    client.join(room);
    const snapshot = await this.liveTrackingService.getOnlineOfficers(body?.siteId);
    return { ok: true, room, officers: snapshot };
  }

  @SubscribeMessage(LIVE_TRACKING_EVENTS.LEAVE_TRACKING)
  handleLeaveTracking(
    @ConnectedSocket() client: Socket,
    @MessageBody() body?: { siteId?: string },
  ) {
    const room = body?.siteId ? `tracking_site_${body.siteId}` : 'tracking_global';
    client.leave(room);
    return { ok: true, room };
  }

  @SubscribeMessage(LIVE_TRACKING_EVENTS.LOCATION_EMIT)
  async handleOfficerLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: OfficerLocationInput,
  ) {
    const user: SocketUserContext | undefined = client.data?.user;
    if (!user) {
      return { ok: false, error: 'Unauthenticated' };
    }

    if (!this.liveTrackingService.isValidCoordinate(body?.lat, body?.lng)) {
      return { ok: false, error: 'Invalid GPS coordinates' };
    }

    const siteId = body.siteId || user.siteId || '';
    const division = this.liveTrackingService.normalizeDivision(user.division);
    const timestamp = body.timestamp || new Date().toISOString();

    const payload: OfficerLocationPayload = {
      officerId: user.id,
      fullName: user.fullName,
      division,
      siteId,
      lat: body.lat,
      lng: body.lng,
      heading: typeof body.heading === 'number' && Number.isFinite(body.heading) ? body.heading : undefined,
      accuracy: typeof body.accuracy === 'number' && Number.isFinite(body.accuracy) ? body.accuracy : undefined,
      timestamp,
    };

    const wasOnline = this.activeTrackingOfficers.has(user.id);
    const saved = await this.liveTrackingService.upsertLocation(payload);
    if (!saved) {
      return { ok: false, error: 'Failed to store location' };
    }

    if (!wasOnline) {
      this.activeTrackingOfficers.add(user.id);
      const onlinePayload: OfficerPresencePayload = {
        officerId: user.id,
        fullName: user.fullName,
        division,
        siteId,
        timestamp,
      };
      this.emitToTrackingMonitors(siteId, LIVE_TRACKING_EVENTS.OFFICER_ONLINE, onlinePayload);
    }

    this.emitToTrackingMonitors(siteId, LIVE_TRACKING_EVENTS.LOCATION_UPDATE, payload);
    return { ok: true };
  }

  @SubscribeMessage(LIVE_TRACKING_EVENTS.OFFICER_OFFLINE)
  async handleOfficerOffline(@ConnectedSocket() client: Socket) {
    const user: SocketUserContext | undefined = client.data?.user;
    if (!user) return { ok: false };

    this.activeTrackingOfficers.delete(user.id);
    await this.liveTrackingService.removeOfficer(user.id);
    const offlinePayload: OfficerPresencePayload = {
      officerId: user.id,
      fullName: user.fullName,
      division: this.liveTrackingService.normalizeDivision(user.division),
      siteId: user.siteId || undefined,
      timestamp: new Date().toISOString(),
    };
    this.emitToTrackingMonitors(user.siteId, LIVE_TRACKING_EVENTS.OFFICER_OFFLINE, offlinePayload);
    return { ok: true };
  }

  @SubscribeMessage('join:site_room')
  handleJoinSiteRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() siteId: string,
  ) {
    const user: SocketUserContext | undefined = client.data?.user;
    if (!user) return { event: 'error', message: 'Unauthenticated' };
    if (!this.isMonitorRole(user.role) && user.siteId !== siteId) {
      return { event: 'error', message: 'Forbidden site room' };
    }
    client.join(`site_${siteId}`);
    return { event: 'joined', room: `site_${siteId}` };
  }

  @SubscribeMessage('leave:site_room')
  handleLeaveSiteRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() siteId: string,
  ) {
    client.leave(`site_${siteId}`);
    return { event: 'left', room: `site_${siteId}` };
  }

  // Method to dispatch emergency SOS to all admin dashboards
  broadcastSosAlert(alert: any) {
    this.server?.to('tracking_global').emit('sos:new', alert);
    if (alert?.siteId) {
      this.server?.to(`site_${alert.siteId}`).emit('sos:new', alert);
    }
    this.logger.warn(`EMERGENCY SOS BROADCAST TO MONITORS: Alert ID ${alert?.id}`);
  }

  // Method to broadcast checkpoint patrol scan
  broadcastPatrolScan(siteId: string, scan: any) {
    this.server?.to(`site_${siteId}`).emit('patrol:checkpoint_scanned', scan);
    this.server?.to('tracking_global').emit('patrol:activity', scan);
  }

  // Method to broadcast announcement message (Pesan Siaran)
  broadcastAnnouncement(siteId: string | null, message: any) {
    if (siteId) {
      this.server?.to(`site_${siteId}`).emit('broadcast:new', message);
    } else {
      this.server?.emit('broadcast:new', message);
    }
  }

  broadcastAnnouncementUpdated(siteId: string | null, message: any) {
    if (siteId) {
      this.server?.to(`site_${siteId}`).emit('broadcast:updated', message);
    } else {
      this.server?.emit('broadcast:updated', message);
    }
  }

  broadcastAnnouncementDeleted(siteId: string | null, payload: { id: string }) {
    if (siteId) {
      this.server?.to(`site_${siteId}`).emit('broadcast:deleted', payload);
    } else {
      this.server?.emit('broadcast:deleted', payload);
    }
  }
}
