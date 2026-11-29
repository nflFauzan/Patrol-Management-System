'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AttendanceDetailResponse } from '@patrol/types';
import { API_BASE_URL } from '@/lib/api';
import {
  X,
  MapPin,
  Clock,
  CameraOff,
  ZoomIn,
  CheckCircle2,
  AlertTriangle,
  User as UserIcon,
} from 'lucide-react';
import 'leaflet/dist/leaflet.css';

interface AttendancePatroliDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  attendanceId: string | null;
  detailData?: AttendanceDetailResponse | null;
}

function resolveImgSrc(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:image/')) {
    return url;
  }
  const backendOrigin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return url.startsWith('/') ? `${backendOrigin}${url}` : `${backendOrigin}/uploads/${url}`;
}

function formatDistanceLabel(meters?: number | null): string {
  if (meters === null || meters === undefined) return '-';
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

export const AttendancePatroliDetailModal: React.FC<AttendancePatroliDetailModalProps> = ({
  isOpen,
  onClose,
  attendanceId,
  detailData: initialDetail,
}) => {
  const [data, setData] = useState<AttendanceDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<'in' | 'out'>('in');
  const [inImgError, setInImgError] = useState<boolean>(false);
  const [outImgError, setOutImgError] = useState<boolean>(false);
  const [lightboxUrl, setLightboxUrl] = useState<{ src: string; title: string } | null>(null);

  const mapInContainerRef = useRef<HTMLDivElement>(null);
  const mapOutContainerRef = useRef<HTMLDivElement>(null);
  const mapInInstanceRef = useRef<any>(null);
  const mapOutInstanceRef = useRef<any>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxUrl) setLightboxUrl(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, lightboxUrl, onClose]);

  // Load detail data from backend
  useEffect(() => {
    if (!isOpen) {
      setData(null);
      setFetchError(null);
      setInImgError(false);
      setOutImgError(false);
      setActiveMobileTab('in');
      setLightboxUrl(null);
      return;
    }

    if (initialDetail) {
      setData(initialDetail);
      return;
    }

    if (!attendanceId) return;

    let isMounted = true;
    setIsLoading(true);
    setFetchError(null);
    setInImgError(false);
    setOutImgError(false);

    const token = typeof window !== 'undefined' ? localStorage.getItem('patrol_auth_token') || '' : '';

    fetch(`${API_BASE_URL}/attendance/${attendanceId}/detail`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((resData: AttendanceDetailResponse) => {
        if (isMounted) setData(resData);
      })
      .catch(() => {
        if (isMounted) setFetchError('Gagal memuat detail absensi dari server.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, attendanceId, initialDetail]);

  // Leaflet map initialization
  useEffect(() => {
    if (!isOpen || !data) return;
    const currentData = data;
    let isMounted = true;

    async function initLeafletMaps() {
      const L = await import('leaflet');

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      });

      const setupMap = (
        container: HTMLDivElement | null,
        existingMapRef: React.MutableRefObject<any>,
        locations: Array<{ lat: number; lon: number; label: string; personilName?: string }>,
        isClockOutMap: boolean,
      ) => {
        if (!container || !locations || locations.length === 0) return;

        if (existingMapRef.current) {
          existingMapRef.current.remove();
          existingMapRef.current = null;
        }

        // Skip map if clock-out has no coordinates (0, 0)
        const primary = locations[0];
        if (isClockOutMap && primary.lat === 0 && primary.lon === 0) {
          return;
        }

        const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        });

        const satellite = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 19, attribution: '&copy; Esri' },
        );

        const map = L.map(container, {
          center: [primary.lat, primary.lon],
          zoom: 15,
          layers: [osm],
        });

        existingMapRef.current = map;
        const latlngs: [number, number][] = [];

        locations.forEach((loc) => {
          if (loc.lat === 0 && loc.lon === 0) return;
          const marker = L.marker([loc.lat, loc.lon]).addTo(map);
          marker.bindTooltip(loc.label, {
            permanent: false,
            direction: 'top',
            className: 'patroli-marker-tooltip',
          });
          latlngs.push([loc.lat, loc.lon]);
        });

        if (latlngs.length === 2) {
          const line = L.polyline(latlngs, { color: '#0284c7', weight: 3, dashArray: '6, 6' }).addTo(map);
          const dist = map.distance(latlngs[0], latlngs[1]);
          const midLat = (latlngs[0][0] + latlngs[1][0]) / 2;
          const midLng = (latlngs[0][1] + latlngs[1][1]) / 2;
          L.tooltip({ permanent: true, direction: 'center', className: 'patroli-distance-tooltip' })
            .setLatLng([midLat, midLng])
            .setContent(`Jarak: ${formatDistanceLabel(dist)}`)
            .addTo(map);
          map.fitBounds(line.getBounds(), { padding: [36, 36] });
        }

        L.control.layers({ 'Peta Jalan': osm, Satelit: satellite }, {}, { position: 'topright' }).addTo(map);
        setTimeout(() => map.invalidateSize(), 250);
      };

      if (isMounted) {
        setupMap(mapInContainerRef.current, mapInInstanceRef, currentData.locationsIn, false);
        if (currentData.isClockedOut !== false && currentData.clockOutDateFull !== 'Belum Absen Pulang') {
          setupMap(mapOutContainerRef.current, mapOutInstanceRef, currentData.locationsOut, true);
        }
      }
    }

    const timer = setTimeout(initLeafletMaps, 120);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (mapInInstanceRef.current) {
        mapInInstanceRef.current.remove();
        mapInInstanceRef.current = null;
      }
      if (mapOutInstanceRef.current) {
        mapOutInstanceRef.current.remove();
        mapOutInstanceRef.current = null;
      }
    };
  }, [isOpen, data]);

  // Re-invalidate Leaflet size when switching mobile tabs
  useEffect(() => {
    const t = setTimeout(() => {
      mapInInstanceRef.current?.invalidateSize();
      mapOutInstanceRef.current?.invalidateSize();
    }, 100);
    return () => clearTimeout(t);
  }, [activeMobileTab]);

  if (!isOpen) return null;

  const isClockedOut = Boolean(
    data && (data.isClockedOut ?? (data.clockOutAt !== null && data.clockOutAt !== undefined && data.clockOutDateFull !== 'Belum Absen Pulang')),
  );
  const inPhoto = resolveImgSrc(data?.clockInPhotoUrl);
  const outPhoto = resolveImgSrc(data?.clockOutPhotoUrl);
  const avatarSrc = resolveImgSrc(data?.userAvatar);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Compact Quiet Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
              {avatarSrc ? (
                <img src={avatarSrc} alt={data?.personilName || 'Petugas'} className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-5 h-5 text-slate-500" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {data?.personilName || 'Detail Absensi'}
                </h2>
                {data?.division && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700">
                    {data.division}
                  </span>
                )}
                {data?.shiftName && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                    {data.shiftName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {data ? data.siteName : 'Memuat informasi lokasi...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition shrink-0"
            aria-label="Tutup modal detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/40">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
              <div className="w-8 h-8 border-2 border-sky-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium">Memuat detail kehadiran & peta GPS...</p>
            </div>
          ) : fetchError || !data ? (
            <div className="py-16 text-center text-sm text-rose-600 font-medium">
              {fetchError || 'Data absensi tidak ditemukan.'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mobile Segmented Switcher (< lg) */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl lg:hidden">
                <button
                  type="button"
                  onClick={() => setActiveMobileTab('in')}
                  className={`py-2 text-xs font-bold rounded-lg transition ${
                    activeMobileTab === 'in'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Absen Masuk
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMobileTab('out')}
                  className={`py-2 text-xs font-bold rounded-lg transition ${
                    activeMobileTab === 'out'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Absen Pulang
                </button>
              </div>

              {/* 2-Column Split on Desktop (lg:grid-cols-2) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* PANEL 1: ABSEN MASUK */}
                <section
                  className={`bg-white rounded-xl border border-slate-200 p-4 space-y-3 ${
                    activeMobileTab === 'in' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Absen Masuk
                      </span>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 mt-0.5">
                        <Clock className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>{data.clockInDateFull}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                          data.isLate
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {data.isLate ? (
                          <AlertTriangle className="w-3 h-3" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {data.isLate ? data.lateText || 'Terlambat' : 'Tepat Waktu'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                          data.clockInWithinGeofence !== false
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        <MapPin className="w-3 h-3" />
                        {data.clockInWithinGeofence !== false ? 'Dalam Area' : 'Luar Radius'} •{' '}
                        {formatDistanceLabel(data.distanceInMeters)}
                      </span>
                    </div>
                  </div>

                  {/* Photo + Map side by side */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <div className="relative aspect-square w-full rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                        {inPhoto && !inImgError ? (
                          <>
                            <img
                              src={inPhoto}
                              alt="Foto Absen Masuk"
                              className="w-full h-full object-cover cursor-zoom-in"
                              onClick={() => setLightboxUrl({ src: inPhoto, title: `Foto Masuk — ${data.personilName}` })}
                              onError={() => setInImgError(true)}
                            />
                            <button
                              type="button"
                              onClick={() => setLightboxUrl({ src: inPhoto, title: `Foto Masuk — ${data.personilName}` })}
                              className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white hover:bg-slate-900 transition"
                              title="Perbesar foto"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <div className="flex flex-col items-center justify-center text-center p-4 text-slate-400">
                            <CameraOff className="w-7 h-7 mb-1.5" />
                            <span className="text-xs font-semibold text-slate-500">Foto Tidak Tersedia</span>
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              File foto tidak ditemukan di server
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sm:col-span-7">
                      <div
                        ref={mapInContainerRef}
                        id="map_in"
                        className="w-full h-56 sm:h-full min-h-[224px] rounded-xl border border-slate-200 z-0"
                      />
                    </div>
                  </div>
                </section>

                {/* PANEL 2: ABSEN PULANG */}
                <section
                  className={`bg-white rounded-xl border border-slate-200 p-4 space-y-3 ${
                    activeMobileTab === 'out' ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Absen Pulang
                      </span>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 mt-0.5">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{isClockedOut ? data.clockOutDateFull : 'Belum Absen Pulang'}</span>
                      </div>
                    </div>
                    {isClockedOut && (
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {(data.earlyDepartureMinutes || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                            Pulang Awal {data.earlyDepartureMinutes}m
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                            data.clockOutWithinGeofence !== false
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          <MapPin className="w-3 h-3" />
                          {data.clockOutWithinGeofence !== false ? 'Dalam Area' : 'Luar Radius'} •{' '}
                          {formatDistanceLabel(data.distanceOutMeters)}
                        </span>
                      </div>
                    )}
                  </div>

                  {isClockedOut ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-5">
                        <div className="relative aspect-square w-full rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                          {outPhoto && !outImgError ? (
                            <>
                              <img
                                src={outPhoto}
                                alt="Foto Absen Pulang"
                                className="w-full h-full object-cover cursor-zoom-in"
                                onClick={() => setLightboxUrl({ src: outPhoto, title: `Foto Pulang — ${data.personilName}` })}
                                onError={() => setOutImgError(true)}
                              />
                              <button
                                type="button"
                                onClick={() => setLightboxUrl({ src: outPhoto, title: `Foto Pulang — ${data.personilName}` })}
                                className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white hover:bg-slate-900 transition"
                                title="Perbesar foto"
                              >
                                <ZoomIn className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <div className="flex flex-col items-center justify-center text-center p-4 text-slate-400">
                              <CameraOff className="w-7 h-7 mb-1.5" />
                              <span className="text-xs font-semibold text-slate-500">Foto Tidak Tersedia</span>
                              <span className="text-[10px] text-slate-400 mt-0.5">
                                Petugas sudah pulang, namun file foto tidak ada di server
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="sm:col-span-7">
                        <div
                          ref={mapOutContainerRef}
                          id="map_out"
                          className="w-full h-56 sm:h-full min-h-[224px] rounded-xl border border-slate-200 z-0"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="h-56 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center text-center p-6">
                      <Clock className="w-8 h-8 text-slate-300 mb-2" />
                      <p className="text-xs font-semibold text-slate-600">Petugas Belum Absen Pulang</p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Foto dan lokasi pulang akan tampil otomatis setelah petugas melakukan check-out.
                      </p>
                    </div>
                  )}
                </section>
              </div>

              {data.correctionNotes && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900">
                  <span className="font-bold">Catatan Koreksi Supervisor: </span>
                  {data.correctionNotes}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-4 sm:px-6 py-3 bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition"
          >
            Tutup
          </button>
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="flex items-center justify-between w-full max-w-2xl text-white mb-3">
            <span className="text-sm font-semibold">{lightboxUrl.title}</span>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <img
            src={lightboxUrl.src}
            alt={lightboxUrl.title}
            className="max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <style jsx global>{`
        .patroli-marker-tooltip {
          background-color: #0f172a !important;
          color: #ffffff !important;
          border: 1px solid #0f172a !important;
          font-weight: 600 !important;
          font-size: 11px !important;
          border-radius: 6px !important;
          padding: 3px 8px !important;
        }
        .patroli-distance-tooltip {
          background-color: #0284c7 !important;
          color: #ffffff !important;
          border: 1px solid #0284c7 !important;
          font-weight: 700 !important;
          font-size: 11px !important;
          border-radius: 6px !important;
          padding: 3px 8px !important;
        }
      `}</style>
    </div>
  );
};
