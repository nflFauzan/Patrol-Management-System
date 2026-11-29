import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import io, { Socket } from 'socket.io-client';
import { ShieldAlert, ExternalLink, VolumeX, BellRing } from 'lucide-react';
import { useAuth } from './AuthContext';
import { apiClient } from '../services/api';

interface IncomingSosAlert {
  id: string;
  userId?: string;
  officerName: string;
  division: string;
  siteName: string;
  latitude: number;
  longitude: number;
  mapsUrl: string;
  triggeredAt: string;
  message?: string;
}

interface SosListenerContextType {
  pushSupported: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  enableBackgroundPush: () => Promise<boolean>;
}

const SosListenerContext = createContext<SosListenerContextType>({
  pushSupported: false,
  pushPermission: 'unsupported',
  enableBackgroundPush: async () => false,
});

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const SosListenerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [incomingSos, setIncomingSos] = useState<IncomingSosAlert | null>(null);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const socketRef = useRef<Socket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sirenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const pushSupported =
    typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const stopIncomingSiren = useCallback(() => {
    if (sirenTimerRef.current) {
      clearInterval(sirenTimerRef.current);
      sirenTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startIncomingSiren = useCallback(() => {
    stopIncomingSiren();
    try {
      if ('vibrate' in navigator) {
        navigator.vibrate([500, 200, 500, 200, 800]);
      }
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const beep = () => {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.linearRampToValueAtTime(1150, now + 0.35);
        osc.frequency.linearRampToValueAtTime(760, now + 0.7);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.exponentialRampToValueAtTime(0.25, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.72);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.75);
      };

      beep();
      sirenTimerRef.current = setInterval(beep, 900);
    } catch {
      // Ignore audio block if user hasn't interacted yet
    }
  }, [stopIncomingSiren]);

  const enableBackgroundPush = useCallback(async (): Promise<boolean> => {
    if (!pushSupported || !isAuthenticated) return false;
    try {
      const perm = await Notification.requestPermission();
      setPushPermission(perm);
      if (perm !== 'granted') return false;

      const keyRes = await apiClient.get('/sos/vapid-public-key');
      const publicKey = keyRes.data?.publicKey;
      if (!publicKey) return true; // Permission granted; backend VAPID key not yet set

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const sub =
        existing ||
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
        }));

      const json = sub.toJSON();
      await apiClient.post('/sos/push-subscribe', {
        endpoint: json.endpoint,
        keys: json.keys,
        userAgent: navigator.userAgent,
      });
      return true;
    } catch {
      return false;
    }
  }, [pushSupported, isAuthenticated]);

  // Auto-sync subscription if permission was already granted
  useEffect(() => {
    if (isAuthenticated && pushSupported && Notification.permission === 'granted') {
      enableBackgroundPush();
    }
  }, [isAuthenticated, pushSupported, enableBackgroundPush]);

  // Global Socket.IO listener for SOS alerts across all PWA accounts
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const apiBase = import.meta.env.VITE_API_URL || '/api/v1';
    const socketOrigin = apiBase.startsWith('http')
      ? apiBase.replace(/\/api\/v1\/?$/, '')
      : window.location.origin;

    const socket = io(socketOrigin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (user.siteId) {
        socket.emit('join:site_room', user.siteId);
      }
    });

    socket.on('sos:new', (alertData: any) => {
      // Do not alarm the sender's own screen if they just pressed SOS
      if (alertData?.userId && alertData.userId === user.id) return;

      setIncomingSos({
        id: alertData.id || `sos-${Date.now()}`,
        userId: alertData.userId,
        officerName: alertData.officerName || 'Rekan Lapangan',
        division: alertData.division || 'Security',
        siteName: alertData.siteName || 'Area Operasional',
        latitude: Number(alertData.latitude || 0),
        longitude: Number(alertData.longitude || 0),
        mapsUrl:
          alertData.mapsUrl ||
          `https://www.google.com/maps?q=${alertData.latitude || 0},${alertData.longitude || 0}`,
        triggeredAt: alertData.triggeredAt || new Date().toISOString(),
        message: alertData.message,
      });
      startIncomingSiren();
    });

    socket.on('sos:status_changed', (payload: any) => {
      if (payload?.alertStatus === 'ACKNOWLEDGED' || payload?.alertStatus === 'RESOLVED') {
        setIncomingSos((prev) => (prev && (!payload.alertId || prev.id === payload.alertId) ? null : prev));
        stopIncomingSiren();
      }
    });

    return () => {
      stopIncomingSiren();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, user, startIncomingSiren, stopIncomingSiren]);

  return (
    <SosListenerContext.Provider value={{ pushSupported, pushPermission, enableBackgroundPush }}>
      {children}

      {incomingSos && (
        <div className="fixed inset-0 z-[9999] bg-rose-950/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border-2 border-rose-500 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-600 text-white flex items-center justify-center animate-bounce shadow-lg">
              <ShieldAlert className="w-9 h-9" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-black uppercase">
                <BellRing className="w-3 h-3" /> SINYAL DARURAT SOS REKAN
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 mt-2">{incomingSos.officerName}</h2>
              <p className="text-xs font-semibold text-slate-600">
                {incomingSos.division} • {incomingSos.siteName}
              </p>
              {incomingSos.message && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2 mt-2 font-medium">
                  {incomingSos.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <a
                href={incomingSos.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Buka Lokasi di Google Maps</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  stopIncomingSiren();
                  setIncomingSos(null);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2"
              >
                <VolumeX className="w-4 h-4" />
                <span>Matikan Sirine &amp; Tutup</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </SosListenerContext.Provider>
  );
};

export const useSosListener = () => useContext(SosListenerContext);
