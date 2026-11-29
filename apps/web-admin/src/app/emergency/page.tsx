'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  ShieldAlert,
  ExternalLink,
  MapPin,
  CheckCircle2,
  Phone,
  Volume2,
  VolumeX,
  Search,
  ChevronLeft,
  ChevronRight,
  Radio,
  Eye,
  AlertTriangle,
  Clock,
  ChevronDown,
  RefreshCw,
  X,
} from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { PanicAlertModal } from '../../components/PanicAlertModal';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../../components/ui/SkeuomorphicButton';
import { InsetInput } from '../../components/ui/InsetInput';
import axios from 'axios';
import { API_BASE_URL } from '@/lib/api';

const EmergencyLeafletMap = dynamic(
  () => import('../../components/EmergencyLeafletMap'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[280px] bg-slate-100 flex flex-col items-center justify-center text-xs text-slate-500 rounded-xl border border-slate-200">
        <div className="w-6 h-6 border-2 border-rose-600 border-t-transparent rounded-full animate-spin mb-2" />
        <span>Memuat Peta Spasial Leaflet...</span>
      </div>
    ),
  },
);

export interface EmergencyLogEntry {
  id: string;
  siteId?: string;
  siteName: string;
  userId?: string;
  officerName: string;
  officerPhone?: string;
  division: string;
  photoUrl?: string | null;
  latitude: number;
  longitude: number;
  mapsUrl: string;
  triggeredAt: string;
  formattedTime: string;
  dayName: string;
  timeOnly: string;
  alertStatus: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | string;
  isWhatsappDispatched: boolean;
  acknowledgedBy?: string | null;
  acknowledgedByName?: string | null;
  acknowledgedAt?: string | null;
  resolutionNotes?: string | null;
}

function formatWibDateTime(iso?: string | null): string {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    const datePart = d.toLocaleDateString('id-ID', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    });
    const timePart = d.toLocaleTimeString('id-ID', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta',
    });
    return `${datePart} | ${timePart} WIB`;
  } catch {
    return iso;
  }
}

function formatWibTimeOnly(iso?: string | null): string {
  if (!iso) return '-';
  try {
    return (
      new Date(iso).toLocaleTimeString('id-ID', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) + ' WIB'
    );
  } catch {
    return '-';
  }
}

export default function EmergencyPage() {
  const { activeSosAlert, setActiveSosAlert, isSirenMuted, setIsSirenMuted, sites } = useData();

  const [logs, setLogs] = useState<EmergencyLogEntry[]>([]);
  const [activeAlerts, setActiveAlerts] = useState<EmergencyLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [siteFilter, setSiteFilter] = useState<string>('__ALL__');
  const [statusFilter, setStatusFilter] = useState<string>('__ALL__');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedLog, setSelectedLog] = useState<EmergencyLogEntry | null>(null);

  // Resolution modal state
  const [resolvingTarget, setResolvingTarget] = useState<{ id: string; officerName: string } | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<string>('');
  const [isFalseAlarm, setIsFalseAlarm] = useState<boolean>(false);
  const [isSubmittingAction, setIsSubmittingAction] = useState<boolean>(false);

  // Panic Modal state
  const [isPanicModalOpen, setIsPanicModalOpen] = useState<boolean>(false);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('patrol_auth_token') || '' : '';
    return { Authorization: `Bearer ${token}` };
  };

  const fetchSosData = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const headers = getAuthHeaders();
      const [logsRes, activeRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/sos/logs`, {
          headers,
          params: {
            page: 1,
            limit: 100,
            search: searchQuery || undefined,
            siteId: siteFilter !== '__ALL__' ? siteFilter : undefined,
            status: statusFilter !== '__ALL__' ? statusFilter : undefined,
          },
          timeout: 8000,
        }),
        axios.get(`${API_BASE_URL}/sos/active`, { headers, timeout: 8000 }),
      ]);

      const fetchedLogs: EmergencyLogEntry[] = Array.isArray(logsRes.data?.data) ? logsRes.data.data : [];
      setLogs(fetchedLogs);

      const fetchedActive: any[] = Array.isArray(activeRes.data) ? activeRes.data : [];
      const normalizedActive: EmergencyLogEntry[] = fetchedActive.map((a) => ({
        ...a,
        mapsUrl: a.mapsUrl || `https://www.google.com/maps?q=${a.latitude},${a.longitude}`,
        formattedTime: formatWibDateTime(a.triggeredAt),
        dayName: '',
        timeOnly: formatWibTimeOnly(a.triggeredAt),
      }));
      setActiveAlerts(normalizedActive);
    } catch (err: any) {
      setFetchError(err?.response?.data?.message || 'Gagal memuat data Pusat Darurat SOS dari server.');
    } finally {
      setIsLoading(false);
    }
  }, [siteFilter, statusFilter, searchQuery]);

  useEffect(() => {
    fetchSosData();
  }, [fetchSosData]);

  // Sync live WebSocket activeSosAlert
  useEffect(() => {
    if (activeSosAlert) {
      setIsPanicModalOpen(true);
      const formatted = formatWibDateTime(activeSosAlert.triggeredAt);
      const newEntry: EmergencyLogEntry = {
        id: activeSosAlert.id,
        siteId: (activeSosAlert as any).siteId,
        siteName: activeSosAlert.siteName || 'Area Fasilitas',
        officerName: activeSosAlert.officerName || 'Petugas Lapangan',
        officerPhone: activeSosAlert.officerPhone,
        division: activeSosAlert.division || 'Security',
        latitude: activeSosAlert.latitude,
        longitude: activeSosAlert.longitude,
        mapsUrl:
          activeSosAlert.mapsUrl ||
          `https://www.google.com/maps?q=${activeSosAlert.latitude},${activeSosAlert.longitude}`,
        triggeredAt: activeSosAlert.triggeredAt || new Date().toISOString(),
        dayName: formatted.split(' | ')[0] || '',
        timeOnly: formatWibTimeOnly(activeSosAlert.triggeredAt),
        formattedTime: formatted,
        alertStatus: 'ACTIVE',
        isWhatsappDispatched: activeSosAlert.isWhatsappDispatched ?? true,
      };

      setLogs((prev) => (prev.some((l) => l.id === newEntry.id) ? prev : [newEntry, ...prev]));
      setActiveAlerts((prev) => (prev.some((l) => l.id === newEntry.id) ? prev : [newEntry, ...prev]));
    }
  }, [activeSosAlert]);

  const handleAcknowledge = async (alertId: string) => {
    setIsSubmittingAction(true);
    try {
      await axios.post(`${API_BASE_URL}/sos/${alertId}/acknowledge`, {}, { headers: getAuthHeaders() });
      if (activeSosAlert?.id === alertId) {
        setActiveSosAlert(null);
      }
      await fetchSosData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal melakukan Acknowledge alarm.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTarget || !resolutionNotes.trim()) return;
    setIsSubmittingAction(true);
    try {
      await axios.post(
        `${API_BASE_URL}/sos/${resolvingTarget.id}/resolve`,
        { resolutionNotes: resolutionNotes.trim(), isFalseAlarm },
        { headers: getAuthHeaders() },
      );
      if (activeSosAlert?.id === resolvingTarget.id) {
        setActiveSosAlert(null);
      }
      setResolvingTarget(null);
      setResolutionNotes('');
      setIsFalseAlarm(false);
      await fetchSosData();
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Gagal menyelesaikan insiden SOS.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Client-side search refinement on top of API results
  const filteredLogs = useMemo(() => {
    return logs.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        q === '' ||
        item.officerName.toLowerCase().includes(q) ||
        item.division.toLowerCase().includes(q) ||
        item.siteName.toLowerCase().includes(q) ||
        item.formattedTime.toLowerCase().includes(q);
      const matchStatus = statusFilter === '__ALL__' || item.alertStatus === statusFilter;
      const matchSite = siteFilter === '__ALL__' || item.siteId === siteFilter || item.siteName === siteFilter;
      return matchSearch && matchStatus && matchSite;
    });
  }, [logs, searchQuery, statusFilter, siteFilter]);

  const kpiCounts = useMemo(() => {
    const active = logs.filter((l) => l.alertStatus === 'ACTIVE').length;
    const ack = logs.filter((l) => l.alertStatus === 'ACKNOWLEDGED').length;
    const resolved = logs.filter((l) => l.alertStatus === 'RESOLVED').length;
    return { active, ack, resolved, total: logs.length };
  }, [logs]);

  const totalEntries = filteredLogs.length;
  const totalPages = Math.ceil(totalEntries / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalEntries);
  const currentEntries = filteredLogs.slice(startIndex, endIndex);

  const primaryBannerAlert = activeAlerts[0] || null;

  return (
    <div className="space-y-5 font-sans select-none">
      {/* Top Header Card */}
      <SurfaceCard variant="elevated" padding="md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              <span>Emergency SOS Command Center</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Pemantauan darurat real-time, respon supervisor (Acknowledge &amp; Berita Acara), serta integrasi WhatsApp Gateway
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold">
              <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-600" />
              <span>Live WebSocket</span>
            </div>

            <button
              type="button"
              onClick={() => setIsSirenMuted(!isSirenMuted)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                isSirenMuted
                  ? 'bg-slate-100 text-slate-600 border-slate-300'
                  : 'bg-rose-50 text-rose-700 border-rose-300'
              }`}
            >
              {isSirenMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{isSirenMuted ? 'Sirine Muted' : 'Sirine Aktif'}</span>
            </button>

            <button
              type="button"
              onClick={fetchSosData}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPanicModalOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition"
              title="Uji coba popup sirine lokal tanpa menulis ke database"
            >
              Uji Sirine Lokal
            </button>
          </div>
        </div>
      </SurfaceCard>

      {/* 4 Compact KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SurfaceCard variant="elevated" padding="sm" className="border-l-4 border-l-rose-500">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Alarm Aktif</span>
          <div className="text-2xl font-black text-rose-600 mt-0.5">{kpiCounts.active}</div>
        </SurfaceCard>
        <SurfaceCard variant="elevated" padding="sm" className="border-l-4 border-l-amber-500">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Sedang Ditangani</span>
          <div className="text-2xl font-black text-amber-600 mt-0.5">{kpiCounts.ack}</div>
        </SurfaceCard>
        <SurfaceCard variant="elevated" padding="sm" className="border-l-4 border-l-emerald-500">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selesai / Teratasi</span>
          <div className="text-2xl font-black text-emerald-600 mt-0.5">{kpiCounts.resolved}</div>
        </SurfaceCard>
        <SurfaceCard variant="elevated" padding="sm" className="border-l-4 border-l-slate-400">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Kejadian</span>
          <div className="text-2xl font-black text-slate-800 mt-0.5">{kpiCounts.total}</div>
        </SurfaceCard>
      </div>

      {/* Active Emergency Alert Banner (Calm, High-Readability, No Whole-Card Blink) */}
      {primaryBannerAlert && (
        <SurfaceCard
          variant="elevated"
          padding="md"
          className="border border-rose-300 border-l-4 border-l-rose-600 bg-rose-50/30 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-200 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-rose-600 text-white rounded-xl shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 bg-rose-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    {primaryBannerAlert.alertStatus === 'ACTIVE' ? 'ALARM AKTIF DARURAT' : 'SEDANG DITANGANI'}
                  </span>
                  {activeAlerts.length > 1 && (
                    <span className="text-[11px] font-bold text-rose-700">
                      +{activeAlerts.length - 1} alarm aktif lainnya
                    </span>
                  )}
                </div>
                <h2 className="text-base font-extrabold text-slate-900 mt-1">
                  {primaryBannerAlert.officerName} ({primaryBannerAlert.division})
                </h2>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
              {formatWibDateTime(primaryBannerAlert.triggeredAt)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-white rounded-xl border border-slate-200">
              <span className="text-slate-500 block mb-0.5 font-medium">Lokasi Fasilitas:</span>
              <strong className="text-slate-900 text-sm font-bold">{primaryBannerAlert.siteName}</strong>
            </div>
            <div className="p-3 bg-white rounded-xl border border-slate-200">
              <span className="text-slate-500 block mb-0.5 font-medium">Kontak Petugas:</span>
              <strong className="text-slate-900 text-sm flex items-center gap-1.5 font-bold">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>{primaryBannerAlert.officerPhone || '-'}</span>
              </strong>
            </div>
            <div className="p-3 bg-white rounded-xl border border-slate-200">
              <span className="text-slate-500 block mb-0.5 font-medium">Koordinat GPS:</span>
              <strong className="text-slate-900 text-sm font-mono font-bold">
                {primaryBannerAlert.latitude.toFixed(6)}, {primaryBannerAlert.longitude.toFixed(6)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <SkeuomorphicButton
              variant="secondary"
              size="sm"
              icon={Eye}
              onClick={() => setSelectedLog(primaryBannerAlert)}
            >
              Peta &amp; Timeline
            </SkeuomorphicButton>
            <a href={primaryBannerAlert.mapsUrl} target="_blank" rel="noreferrer">
              <SkeuomorphicButton variant="secondary" size="sm" icon={ExternalLink}>
                Google Maps
              </SkeuomorphicButton>
            </a>
            {primaryBannerAlert.alertStatus === 'ACTIVE' && (
              <SkeuomorphicButton
                variant="primary"
                size="sm"
                icon={Clock}
                onClick={() => handleAcknowledge(primaryBannerAlert.id)}
                disabled={isSubmittingAction}
              >
                Acknowledge (Tangani)
              </SkeuomorphicButton>
            )}
            <SkeuomorphicButton
              variant="primary"
              size="sm"
              icon={CheckCircle2}
              onClick={() => {
                setResolvingTarget({ id: primaryBannerAlert.id, officerName: primaryBannerAlert.officerName });
                setResolutionNotes('');
                setIsFalseAlarm(false);
              }}
              disabled={isSubmittingAction}
            >
              Selesaikan Insiden
            </SkeuomorphicButton>
          </div>
        </SurfaceCard>
      )}

      {/* Main Log Table */}
      <SurfaceCard variant="elevated" padding="none" className="overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-rose-100 text-rose-700 rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-slate-800">Log Kejadian Kedaruratan SOS</h2>
          </div>
          <span className="text-xs text-slate-500 font-medium">Total {totalEntries} Catatan</span>
        </div>

        {/* Filter Controls */}
        <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 bg-white">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <select
                value={siteFilter}
                onChange={(e) => {
                  setSiteFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none bg-slate-50 hover:bg-white text-slate-800 font-semibold rounded-xl px-3 pr-8 py-2 border border-slate-200/90 cursor-pointer focus:outline-none"
              >
                <option value="__ALL__">Semua Lokasi Fasilitas</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
            </div>

            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="appearance-none bg-slate-50 hover:bg-white text-slate-800 font-semibold rounded-xl px-3 pr-8 py-2 border border-slate-200/90 cursor-pointer focus:outline-none"
              >
                <option value="__ALL__">Semua Status Alarm</option>
                <option value="ACTIVE">ACTIVE (Butuh Respon)</option>
                <option value="ACKNOWLEDGED">ACKNOWLEDGED (Ditangani)</option>
                <option value="RESOLVED">RESOLVED (Selesai)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
            </div>
          </div>

          <div className="w-full sm:w-64">
            <InsetInput
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari nama, waktu, lokasi..."
              icon={Search}
            />
          </div>
        </div>

        {fetchError && (
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-700">
            {fetchError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 text-slate-500 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                <th className="py-3 px-4">Nama Personil</th>
                <th className="py-3 px-4">Waktu Kejadian (WIB)</th>
                <th className="py-3 px-4">Lokasi Area / Site</th>
                <th className="py-3 px-4 text-center">WhatsApp</th>
                <th className="py-3 px-4 text-center">Status Alarm</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Memuat data kejadian darurat...
                  </td>
                </tr>
              ) : currentEntries.length > 0 ? (
                currentEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{row.officerName}</div>
                      <div className="text-[10px] text-slate-500">{row.division}</div>
                    </td>

                    <td className="py-3 px-4 font-mono text-slate-700">
                      {row.formattedTime || formatWibDateTime(row.triggeredAt)}
                    </td>

                    <td className="py-3 px-4 font-semibold text-slate-800">{row.siteName}</td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          row.isWhatsappDispatched
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {row.isWhatsappDispatched ? 'Terkirim' : 'Tidak Terkirim'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                          row.alertStatus === 'ACTIVE'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : row.alertStatus === 'ACKNOWLEDGED'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {row.alertStatus}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(row)}
                          className="p-1.5 text-sky-600 hover:text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg border border-sky-200 transition"
                          title="Lihat Peta & Timeline Penanganan"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {row.alertStatus === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleAcknowledge(row.id)}
                            className="px-2 py-1 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-200 transition"
                          >
                            Ack
                          </button>
                        )}
                        {row.alertStatus !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setResolvingTarget({ id: row.id, officerName: row.officerName });
                              setResolutionNotes('');
                              setIsFalseAlarm(false);
                            }}
                            className="px-2 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition"
                          >
                            Selesai
                          </button>
                        )}
                        <a
                          href={row.mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition"
                          title="Buka Google Maps"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Tidak ada catatan kedaruratan SOS yang ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 p-4 border-t border-slate-100">
          <div>
            Menampilkan {totalEntries === 0 ? 0 : startIndex + 1}-{endIndex} dari {totalEntries} data
          </div>

          <div className="flex items-center space-x-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setCurrentPage(pg)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition ${
                  currentPage === pg
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {pg}
              </button>
            ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </SurfaceCard>

      {/* DEDICATED SIREN PANIC ALERT MODAL (Dynamic Data) */}
      <PanicAlertModal
        isOpen={isPanicModalOpen}
        onClose={() => setIsPanicModalOpen(false)}
        onAcknowledge={() => {
          if (activeSosAlert?.id) {
            handleAcknowledge(activeSosAlert.id);
          }
        }}
        areaName={activeSosAlert?.siteName || primaryBannerAlert?.siteName || 'Simulasi Pos Operasional'}
        timeString={
          activeSosAlert
            ? formatWibTimeOnly(activeSosAlert.triggeredAt)
            : formatWibTimeOnly(new Date().toISOString())
        }
        reporterName={activeSosAlert?.officerName || primaryBannerAlert?.officerName || 'Simulasi Petugas'}
        coords={
          activeSosAlert
            ? `${activeSosAlert.latitude.toFixed(6)}, ${activeSosAlert.longitude.toFixed(6)}`
            : undefined
        }
      />

      {/* DETAIL MODAL WITH LEAFLET MAP & SOP AUDIT TIMELINE */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-400" />
                <span>Detail Insiden SOS: {selectedLog.officerName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="h-[260px] rounded-xl overflow-hidden border border-slate-200">
                <EmergencyLeafletMap
                  latitude={selectedLog.latitude}
                  longitude={selectedLog.longitude}
                  officerName={selectedLog.officerName}
                  division={selectedLog.division}
                  siteName={selectedLog.siteName}
                  radius={100}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Waktu Dipicu (WIB)</span>
                  <strong className="text-slate-900">{selectedLog.formattedTime || formatWibDateTime(selectedLog.triggeredAt)}</strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Status &amp; WhatsApp Gateway</span>
                  <strong className="text-slate-900">
                    {selectedLog.alertStatus} • WA: {selectedLog.isWhatsappDispatched ? 'Terkirim' : 'Gagal/Tidak Terkirim'}
                  </strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Di-Acknowledge Oleh</span>
                  <strong className="text-slate-900">
                    {selectedLog.acknowledgedByName || selectedLog.acknowledgedBy || 'Belum di-acknowledge'}
                    {selectedLog.acknowledgedAt ? ` (${formatWibTimeOnly(selectedLog.acknowledgedAt)})` : ''}
                  </strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block">Catatan Penyelesaian</span>
                  <strong className="text-slate-900">{selectedLog.resolutionNotes || '-'}</strong>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                <a href={selectedLog.mapsUrl} target="_blank" rel="noreferrer">
                  <SkeuomorphicButton variant="secondary" size="sm" icon={ExternalLink}>
                    Google Maps
                  </SkeuomorphicButton>
                </a>
                {selectedLog.alertStatus === 'ACTIVE' && (
                  <SkeuomorphicButton
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      await handleAcknowledge(selectedLog.id);
                      setSelectedLog(null);
                    }}
                  >
                    Acknowledge
                  </SkeuomorphicButton>
                )}
                {selectedLog.alertStatus !== 'RESOLVED' && (
                  <SkeuomorphicButton
                    variant="primary"
                    size="sm"
                    icon={CheckCircle2}
                    onClick={() => {
                      const target = { id: selectedLog.id, officerName: selectedLog.officerName };
                      setSelectedLog(null);
                      setResolvingTarget(target);
                      setResolutionNotes('');
                      setIsFalseAlarm(false);
                    }}
                  >
                    Selesaikan Insiden
                  </SkeuomorphicButton>
                )}
                <SkeuomorphicButton variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                  Tutup
                </SkeuomorphicButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESOLUTION MODAL (SOP Berita Acara Penyelesaian) */}
      {resolvingTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Berita Acara Penyelesaian SOS — {resolvingTarget.officerName}
              </h3>
              <button
                type="button"
                onClick={() => setResolvingTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResolveSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Catatan Penanganan / Kronologi *
                </label>
                <textarea
                  required
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Contoh: Tim patroli sudah tiba di lokasi, situasi aman terkendali..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <label className="flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFalseAlarm}
                  onChange={(e) => setIsFalseAlarm(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Tandai sebagai False Alarm (kepencet / uji coba)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResolvingTarget(null)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAction}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
                >
                  {isSubmittingAction ? 'Menyimpan...' : 'Simpan & Selesaikan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
