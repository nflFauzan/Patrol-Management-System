import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { io } from 'socket.io-client';
import {
  LIVE_TRACKING_EVENTS,
  LiveTrackingDivision,
  OfficerLocationPayload,
  OfficerPresencePayload,
} from '@patrol/types';
import { Crosshair, Users, Radio } from 'lucide-react';

interface LiveTrackingMapProps {
  siteId?: string;
  geofenceCenter?: { lat: number; lng: number; radiusMeters: number; name?: string } | null;
}

const DIVISION_STYLE: Record<LiveTrackingDivision, { color: string; short: string }> = {
  Security: { color: '#3B82F6', short: 'SEC' },
  'Cleaning Service': { color: '#10B981', short: 'CLN' },
  Driver: { color: '#F59E0B', short: 'DRV' },
  Staff: { color: '#A1A1A6', short: 'STF' },
};

function createOfficerDivIcon(officer: OfficerLocationPayload, isFocused: boolean): L.DivIcon {
  const style = DIVISION_STYLE[officer.division] || DIVISION_STYLE.Security;
  const ring = isFocused ? 'box-shadow: 0 0 0 4px rgba(212,168,75,0.45);' : '';
  const initials = (officer.fullName || 'P')
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return L.divIcon({
    className: 'officer-live-marker',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `
      <div style="
        width:38px;height:38px;border-radius:9999px;
        background:${style.color};color:#0B0B0D;
        border:2px solid #F5F5F7;${ring}
        display:flex;align-items:center;justify-content:center;
        font-weight:700;font-size:12px;font-family:Inter,sans-serif;
      ">
        ${initials}
      </div>
    `,
  });
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({ siteId, geofenceCenter }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const geofenceCircleRef = useRef<L.Circle | null>(null);

  const [officers, setOfficers] = useState<Record<string, OfficerLocationPayload>>({});
  const [focusedOfficerId, setFocusedOfficerId] = useState<string | null>(null);
  const [divisionFilter, setDivisionFilter] = useState<string>('ALL');

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const initialCenter: [number, number] = geofenceCenter
      ? [geofenceCenter.lat, geofenceCenter.lng]
      : [-6.562713, 106.856165];

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  // Update geofence boundary circle when site changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geofenceCircleRef.current) {
      geofenceCircleRef.current.remove();
      geofenceCircleRef.current = null;
    }

    if (geofenceCenter && Number.isFinite(geofenceCenter.lat) && Number.isFinite(geofenceCenter.lng)) {
      geofenceCircleRef.current = L.circle([geofenceCenter.lat, geofenceCenter.lng], {
        radius: geofenceCenter.radiusMeters || 100,
        color: '#D4A84B',
        fillColor: '#D4A84B',
        fillOpacity: 0.08,
        weight: 1.5,
        dashArray: '6 4',
      }).addTo(map);
    }
  }, [geofenceCenter]);

  // Connect JWT-authenticated Socket.io for live updates
  useEffect(() => {
    const token = localStorage.getItem('patrol_auth_token');
    if (!token) return;

    const env = (import.meta as any).env || {};
    const apiOrigin = typeof env.VITE_API_URL === 'string' && env.VITE_API_URL.startsWith('http')
      ? env.VITE_API_URL.replace(/\/api\/v1\/?$/i, '')
      : '';
    const socketUrl = env.VITE_WS_URL || apiOrigin || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit(
        LIVE_TRACKING_EVENTS.JOIN_TRACKING,
        { siteId: siteId || undefined },
        (res?: { ok?: boolean; officers?: OfficerLocationPayload[] }) => {
          if (res?.ok && Array.isArray(res.officers)) {
            const next: Record<string, OfficerLocationPayload> = {};
            for (const o of res.officers) next[o.officerId] = o;
            setOfficers(next);
          }
        },
      );
    });

    socket.on(LIVE_TRACKING_EVENTS.LOCATION_UPDATE, (payload: OfficerLocationPayload) => {
      setOfficers((prev) => ({ ...prev, [payload.officerId]: payload }));
    });

    socket.on(LIVE_TRACKING_EVENTS.OFFICER_ONLINE, (presence: OfficerPresencePayload) => {
      setOfficers((prev) => {
        if (prev[presence.officerId]) return prev;
        return prev;
      });
    });

    socket.on(LIVE_TRACKING_EVENTS.OFFICER_OFFLINE, (presence: OfficerPresencePayload) => {
      setOfficers((prev) => {
        const copy = { ...prev };
        delete copy[presence.officerId];
        return copy;
      });
      setFocusedOfficerId((cur) => (cur === presence.officerId ? null : cur));
    });

    return () => {
      socket.emit(LIVE_TRACKING_EVENTS.LEAVE_TRACKING, { siteId: siteId || undefined });
      socket.disconnect();
    };
  }, [siteId]);

  const filteredOfficers = useMemo(() => {
    return Object.values(officers).filter(
      (o) => divisionFilter === 'ALL' || o.division === divisionFilter,
    );
  }, [officers, divisionFilter]);

  // Sync markers smoothly without re-creating the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const visibleIds = new Set(filteredOfficers.map((o) => o.officerId));

    // Remove markers no longer visible/online
    for (const [id, marker] of markersRef.current.entries()) {
      if (!visibleIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    for (const officer of filteredOfficers) {
      const isFocused = focusedOfficerId === officer.officerId;
      const existing = markersRef.current.get(officer.officerId);
      const timeLabel = new Date(officer.timestamp).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const popupHtml = `
        <div style="font-family:Inter,sans-serif;min-width:160px;">
          <div style="font-weight:600;font-size:13px;">${officer.fullName}</div>
          <div style="font-size:11px;color:#555;margin-top:2px;">${officer.division}</div>
          <div style="font-size:11px;color:#666;margin-top:4px;">Update: ${timeLabel} WIB</div>
          ${officer.accuracy ? `<div style="font-size:11px;color:#666;">Akurasi GPS: ±${officer.accuracy}m</div>` : ''}
        </div>
      `;

      if (existing) {
        existing.setLatLng([officer.lat, officer.lng]);
        existing.setIcon(createOfficerDivIcon(officer, isFocused));
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker([officer.lat, officer.lng], {
          icon: createOfficerDivIcon(officer, isFocused),
        })
          .bindPopup(popupHtml)
          .on('click', () => setFocusedOfficerId(officer.officerId))
          .addTo(map);
        markersRef.current.set(officer.officerId, marker);
      }

      if (isFocused) {
        map.panTo([officer.lat, officer.lng], { animate: true });
      }
    }
  }, [filteredOfficers, focusedOfficerId]);

  const handleResetView = () => {
    setFocusedOfficerId(null);
    const map = mapRef.current;
    if (!map) return;
    if (filteredOfficers.length > 0) {
      const bounds = L.latLngBounds(filteredOfficers.map((o) => [o.lat, o.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
    } else if (geofenceCenter) {
      map.setView([geofenceCenter.lat, geofenceCenter.lng], 16);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-8 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[#2E2E32] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[#A1A1A6]">
            <Radio className="w-4 h-4 text-[#34C759]" />
            <span>Petugas Online: <strong className="text-[#F5F5F7] tabular-nums">{filteredOfficers.length}</strong></span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'Security', 'Cleaning Service', 'Driver'] as const).map((div) => (
              <button
                key={div}
                type="button"
                onClick={() => setDivisionFilter(div)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  divisionFilter === div
                    ? 'bg-[#D4A84B] text-[#0B0B0D]'
                    : 'bg-[#242428] text-[#A1A1A6] hover:text-[#F5F5F7]'
                }`}
              >
                {div === 'ALL' ? 'Semua' : div}
              </button>
            ))}
            {focusedOfficerId && (
              <button
                type="button"
                onClick={handleResetView}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#242428] border border-[#D4A84B]/50 text-[#D4A84B] flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" />
                Tampilkan Semua
              </button>
            )}
          </div>
        </div>

        <div ref={mapContainerRef} className="w-full h-[420px] bg-[#111113] z-0" />

        <div className="px-4 py-2.5 border-t border-[#2E2E32] bg-[#111113] flex flex-wrap items-center gap-4 text-xs text-[#A1A1A6]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" /> Security
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Cleaning Service
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Driver
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-[#D4A84B]" /> Batas Area Pos
          </span>
        </div>
      </div>

      <div className="lg:col-span-4 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 flex flex-col max-h-[520px]">
        <h3 className="text-sm font-semibold text-[#F5F5F7] mb-3">
          Sedang Bertugas ({filteredOfficers.length})
        </h3>
        {filteredOfficers.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-xs text-[#6B6B70]">
            Belum ada petugas yang aktif mengirim lokasi shift saat ini.
          </div>
        ) : (
          <div className="space-y-2 overflow-y-auto pr-1">
            {filteredOfficers.map((officer) => {
              const isFocused = focusedOfficerId === officer.officerId;
              const style = DIVISION_STYLE[officer.division] || DIVISION_STYLE.Security;
              return (
                <div
                  key={officer.officerId}
                  className={`p-3 rounded-[10px] border transition ${
                    isFocused
                      ? 'bg-[#D4A84B]/10 border-[#D4A84B]'
                      : 'bg-[#111113] border-[#2E2E32] hover:bg-[#242428]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F5F5F7] truncate">{officer.fullName}</p>
                      <p className="text-xs text-[#A1A1A6] flex items-center gap-1.5 mt-0.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: style.color }} />
                        {officer.division}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFocusedOfficerId(isFocused ? null : officer.officerId)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1 shrink-0 ${
                        isFocused
                          ? 'bg-[#D4A84B] text-[#0B0B0D]'
                          : 'bg-[#242428] text-[#F5F5F7] hover:bg-[#2E2E32]'
                      }`}
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {isFocused ? 'Fokus' : 'Ikuti'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
