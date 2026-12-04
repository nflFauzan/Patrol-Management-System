import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Eye,
  X,
  RotateCcw,
} from 'lucide-react';
import { attendanceApi } from '../services/api';
import { Attendance, AttendanceStatus } from '@patrol/types';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../components/ui/SkeuomorphicButton';
import { StatusBadge } from '../components/ui/StatusBadge';

function getTodayWibDateStr(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

function getAttendanceStatusBadge(item: Attendance): { variant: 'success' | 'warning' | 'info' | 'danger'; label: string } {
  if (item.status === AttendanceStatus.SICK) {
    return { variant: 'info', label: 'Sakit' };
  }
  if (item.status === AttendanceStatus.PERMISSION) {
    return { variant: 'info', label: 'Izin' };
  }
  const lateMins = Number(item.lateMinutes || 0);
  const isLate = Boolean(item.isLate) || lateMins > 0;
  if (isLate) {
    return {
      variant: 'warning',
      label: lateMins > 0 ? `Terlambat (${lateMins} mnt)` : 'Terlambat',
    };
  }
  return { variant: 'success', label: 'Hadir Tepat Waktu' };
}

function getClockOutLabel(item: Attendance, todayWib: string): { text: string; isMissingPast: boolean } {
  if (item.clockOutTime) {
    return {
      text:
        new Date(item.clockOutTime).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Jakarta',
        }) + ' WIB',
      isMissingPast: false,
    };
  }
  if (item.status === AttendanceStatus.SICK || item.status === AttendanceStatus.PERMISSION) {
    return { text: '-', isMissingPast: false };
  }
  if (item.date && item.date < todayWib) {
    return { text: 'Tidak Absen Pulang', isMissingPast: true };
  }
  return { text: 'Sedang Dinas', isMissingPast: false };
}

export const AttendanceHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [history, setHistory] = useState<Attendance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<Attendance | null>(null);

  const fetchHistory = useCallback(async (from?: string, to?: string) => {
    setIsLoading(true);
    try {
      const data = await attendanceApi.getUserHistory(50, from || undefined, to || undefined);
      if (Array.isArray(data)) {
        setHistory(data);
      } else if (data && Array.isArray((data as any).data)) {
        setHistory((data as any).data);
      } else {
        setHistory([]);
      }
    } catch (err) {
      console.error('Failed to fetch attendance history', err);
      setHistory([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory(dateFrom, dateTo);
  }, [fetchHistory, dateFrom, dateTo]);

  useEffect(() => {
    if (!selectedRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRecord(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRecord]);

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return (
        d.toLocaleDateString('id-ID', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Jakarta',
        }) +
        ' • ' +
        d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) +
        ' WIB'
      );
    } catch {
      return dateStr;
    }
  };

  const todayWib = getTodayWibDateStr();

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
        <span className="font-extrabold text-sm text-slate-800 tracking-tight">
          Riwayat Absensi Saya
        </span>
        <div className="w-11" />
      </header>

      {/* Main Content Area */}
      <main className="px-4 pt-4 max-w-md mx-auto w-full flex-1 space-y-3">
        {/* Date Filter Bar */}
        <SurfaceCard className="p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-600">Filter Tanggal</span>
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
              <label htmlFor="att-date-from" className="block text-[10px] text-slate-500 mb-0.5">
                Dari
              </label>
              <input
                id="att-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label htmlFor="att-date-to" className="block text-[10px] text-slate-500 mb-0.5">
                Sampai
              </label>
              <input
                id="att-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </SurfaceCard>

        {isLoading ? (
          <div className="text-center py-12 text-slate-500 text-xs font-semibold">
            Memuat riwayat absensi...
          </div>
        ) : history.length === 0 ? (
          <SurfaceCard className="p-8 text-center space-y-2">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              {dateFrom || dateTo
                ? 'Tidak ada catatan absensi pada rentang tanggal yang dipilih.'
                : 'Belum ada catatan absensi yang tersimpan.'}
            </p>
          </SurfaceCard>
        ) : (
          history.map((item) => {
            const badge = getAttendanceStatusBadge(item);
            const clockOutInfo = getClockOutLabel(item, todayWib);
            return (
              <SurfaceCard key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center space-x-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600 shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xs font-bold text-slate-800 truncate">
                        {item.date
                          ? new Date(item.date + 'T00:00:00+07:00').toLocaleDateString('id-ID', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              timeZone: 'Asia/Jakarta',
                            })
                          : 'Hari Tugas'}
                      </h2>
                      {item.siteName && (
                        <p className="text-[11px] text-slate-500 truncate">{item.siteName}</p>
                      )}
                    </div>
                  </div>
                  <StatusBadge variant={badge.variant} className="shrink-0 whitespace-nowrap">
                    {badge.label}
                  </StatusBadge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 block font-medium">Jam Masuk</span>
                    <span className="font-bold text-slate-800 block text-xs mt-0.5">
                      {item.clockInTime
                        ? new Date(item.clockInTime).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Asia/Jakarta',
                          }) + ' WIB'
                        : '-'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 block font-medium">Jam Pulang</span>
                    <span
                      className={`font-bold block text-xs mt-0.5 ${
                        clockOutInfo.isMissingPast ? 'text-rose-600' : 'text-slate-800'
                      }`}
                    >
                      {clockOutInfo.text}
                    </span>
                  </div>
                </div>

                <SkeuomorphicButton
                  variant="secondary"
                  size="sm"
                  className="w-full min-h-[44px]"
                  onClick={() => setSelectedRecord(item)}
                  icon={Eye}
                >
                  Lihat Rincian Absensi
                </SkeuomorphicButton>
              </SurfaceCard>
            );
          })
        )}
      </main>

      {/* Detail Modal */}
      {selectedRecord && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-soft-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-800">
                Detail Absensi Harian
              </h3>
              <button
                type="button"
                aria-label="Tutup rincian absensi"
                onClick={() => setSelectedRecord(null)}
                className="w-11 h-11 flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 -mr-2"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              {selectedRecord.siteName && (
                <div>
                  <span className="text-slate-500 block text-[10px]">Lokasi Site:</span>
                  <span className="font-bold">{selectedRecord.siteName}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500 block text-[10px]">Tanggal & Waktu Masuk:</span>
                <span className="font-bold">{formatDate(selectedRecord.clockInTime)}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Tanggal & Waktu Pulang:</span>
                <span className="font-bold">
                  {selectedRecord.clockOutTime
                    ? formatDate(selectedRecord.clockOutTime)
                    : getClockOutLabel(selectedRecord, todayWib).text}
                </span>
              </div>
              {Number(selectedRecord.lateMinutes || 0) > 0 && (
                <div>
                  <span className="text-slate-500 block text-[10px]">Keterlambatan:</span>
                  <span className="font-bold text-amber-700">
                    {selectedRecord.lateMinutes} menit
                  </span>
                </div>
              )}
              <div>
                <span className="text-slate-500 block text-[10px] mb-1">Lokasi Absen:</span>
                <StatusBadge variant={selectedRecord.clockInWithinGeofence ? 'success' : 'warning'}>
                  {selectedRecord.clockInWithinGeofence ? 'Sesuai Lokasi Tugas' : 'Di Luar Area Tugas'}
                </StatusBadge>
              </div>
            </div>

            <SkeuomorphicButton
              variant="primary"
              className="w-full min-h-[44px]"
              onClick={() => setSelectedRecord(null)}
            >
              Tutup
            </SkeuomorphicButton>
          </div>
        </div>
      )}
    </div>
  );
};
