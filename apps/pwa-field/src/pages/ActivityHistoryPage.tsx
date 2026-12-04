import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  User,
  Eye,
  X,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ActivityFeedItem,
  fetchDivisionActivities,
  normalizeDivision,
} from '../utils/activityFeed';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../components/ui/SkeuomorphicButton';
import { StatusBadge } from '../components/ui/StatusBadge';

export const ActivityHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const division = normalizeDivision(user?.division, user?.role);

  const [activities, setActivities] = useState<ActivityFeedItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedActivity, setSelectedActivity] = useState<ActivityFeedItem | null>(null);

  const loadActivities = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const items = await fetchDivisionActivities(user, {
        limit: 50,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setActivities(items);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Gagal memuat riwayat kegiatan.');
      setActivities([]);
    } finally {
      setIsLoading(false);
    }
  }, [user, dateFrom, dateTo]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  useEffect(() => {
    if (!selectedActivity) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedActivity(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedActivity]);

  const pageTitle =
    division === 'CLEANING'
      ? 'Riwayat Tugas Kebersihan'
      : division === 'DRIVER'
        ? 'Riwayat Perjalanan Armada'
        : division === 'STAFF'
          ? 'Riwayat Aktivitas Staff'
          : 'Riwayat Patroli & Laporan';

  return (
    <div className="min-h-screen bg-[#E5E9EE] flex flex-col font-sans pb-10 text-slate-800">
      {/* Top Header App Bar */}
      <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-2.5 border-b border-slate-300/60 flex items-center justify-between">
        <button
          type="button"
          aria-label="Kembali ke Beranda"
          onClick={() => navigate('/dashboard')}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="font-extrabold text-sm text-slate-800 tracking-tight truncate px-2">
          {pageTitle}
        </span>
        <div className="w-11" />
      </header>

      {/* Main Content Area */}
      <main className="px-4 pt-4 max-w-md mx-auto w-full flex-1 space-y-3">
        {/* Date Filter Bar */}
        <SurfaceCard className="p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-600">Filter Tanggal Kegiatan</span>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 min-h-[32px] px-2"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="act-date-from" className="block text-[10px] text-slate-500 mb-0.5">
                Dari
              </label>
              <input
                id="act-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label htmlFor="act-date-to" className="block text-[10px] text-slate-500 mb-0.5">
                Sampai
              </label>
              <input
                id="act-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </SurfaceCard>

        {errorMsg && (
          <SurfaceCard className="p-3 bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
            {errorMsg}
          </SurfaceCard>
        )}

        {isLoading ? (
          <div className="text-center py-12 text-slate-500 text-xs font-semibold">
            Memuat riwayat kegiatan...
          </div>
        ) : activities.length === 0 ? (
          <SurfaceCard className="p-8 text-center space-y-2">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              {dateFrom || dateTo
                ? 'Tidak ada laporan kegiatan pada rentang tanggal tersebut.'
                : 'Belum ada catatan kegiatan atau laporan yang tersimpan.'}
            </p>
          </SurfaceCard>
        ) : (
          activities.map((act) => (
            <SurfaceCard key={act.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600 shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold text-slate-900 truncate">{act.title}</h2>
                    <p className="text-[11px] text-slate-500 truncate">
                      {act.actorName} • {act.wibTimeLabel}
                    </p>
                  </div>
                </div>
                <StatusBadge variant={act.statusVariant} className="shrink-0 whitespace-nowrap">
                  {act.statusLabel}
                </StatusBadge>
              </div>

              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                {act.description}
              </p>

              <SkeuomorphicButton
                variant="secondary"
                size="sm"
                className="w-full min-h-[44px]"
                onClick={() => setSelectedActivity(act)}
                icon={Eye}
              >
                Lihat Rincian Laporan
              </SkeuomorphicButton>
            </SurfaceCard>
          ))
        )}
      </main>

      {/* Detail Modal */}
      {selectedActivity && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-soft-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                Detail Laporan Kegiatan
              </h3>
              <button
                type="button"
                aria-label="Tutup rincian laporan"
                onClick={() => setSelectedActivity(null)}
                className="w-11 h-11 flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 -mr-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700">
              <div>
                <span className="text-slate-500 block text-[10px]">Pelapor:</span>
                <span className="font-bold">{selectedActivity.actorName}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Waktu:</span>
                <span className="font-semibold">{selectedActivity.wibTimeLabel}</span>
              </div>
              {selectedActivity.details.map((row) => (
                <div key={row.label}>
                  <span className="text-slate-500 block text-[10px]">{row.label}:</span>
                  <span className="font-semibold text-slate-800">{row.value}</span>
                </div>
              ))}
            </div>

            <SkeuomorphicButton
              variant="primary"
              className="w-full min-h-[44px]"
              onClick={() => setSelectedActivity(null)}
            >
              Tutup
            </SkeuomorphicButton>
          </div>
        </div>
      )}
    </div>
  );
};
