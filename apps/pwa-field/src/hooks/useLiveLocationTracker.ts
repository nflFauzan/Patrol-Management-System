import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { LIVE_TRACKING_EVENTS, OfficerLocationInput } from '@patrol/types';

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const THROTTLE_MS = 9000; // 8-10 seconds
const MIN_DISTANCE_METERS = 15;
const MAX_ACCEPTABLE_ACCURACY_METERS = 150;

/**
 * Publishes real-time throttled GPS coordinates ONLY while the officer is on duty
 * (activeShift = true after Clock-In). Stops & emits officer:offline on Clock-Out.
 */
export function useLiveLocationTracker(activeShift: boolean, siteId?: string | null) {
  const [trackingState, setTrackingState] = useState<'idle' | 'active' | 'error'>('idle');
  const socketRef = useRef<Socket | null>(null);
  const lastSentRef = useRef<{ lat: number; lng: number; at: number } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('patrol_auth_token');
    if (!activeShift || !token || typeof navigator === 'undefined' || !navigator.geolocation) {
      if (socketRef.current) {
        socketRef.current.emit(LIVE_TRACKING_EVENTS.OFFICER_OFFLINE);
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setTrackingState('idle');
      return;
    }

    const env = (import.meta as any).env || {};
    const apiOrigin = typeof env.VITE_API_URL === 'string' && env.VITE_API_URL.startsWith('http')
      ? env.VITE_API_URL.replace(/\/api\/v1\/?$/i, '')
      : '';
    const socketUrl = env.VITE_WS_URL || apiOrigin || window.location.origin;
    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, heading, accuracy } = pos.coords;
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          return;
        }
        if (typeof accuracy === 'number' && accuracy > MAX_ACCEPTABLE_ACCURACY_METERS) {
          return;
        }

        const now = Date.now();
        const prev = lastSentRef.current;
        const elapsedOk = !prev || now - prev.at >= THROTTLE_MS;
        const distanceOk = prev ? haversineMeters(prev.lat, prev.lng, lat, lng) > MIN_DISTANCE_METERS : true;

        if (!elapsedOk && !distanceOk) {
          return;
        }

        const payload: OfficerLocationInput = {
          siteId: siteId || undefined,
          lat,
          lng,
          heading: typeof heading === 'number' && Number.isFinite(heading) ? heading : undefined,
          accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
          timestamp: new Date(now).toISOString(),
        };

        socket.emit(LIVE_TRACKING_EVENTS.LOCATION_EMIT, payload);
        lastSentRef.current = { lat, lng, at: now };
        setTrackingState('active');
      },
      () => {
        setTrackingState('error');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      socket.emit(LIVE_TRACKING_EVENTS.OFFICER_OFFLINE);
      socket.disconnect();
      socketRef.current = null;
      lastSentRef.current = null;
      setTrackingState('idle');
    };
  }, [activeShift, siteId]);

  return trackingState;
}
