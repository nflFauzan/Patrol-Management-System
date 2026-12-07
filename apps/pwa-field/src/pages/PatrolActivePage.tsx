import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { checkpointsApi, cleaningApi, patrolApi } from '../services/api';
import { normalizeDivision } from '../utils/activityFeed';
import { OfflineStatusBar } from '../components/OfflineStatusBar';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../components/ui/SkeuomorphicButton';
import { StatusBadge } from '../components/ui/StatusBadge';

interface CheckpointItem {
  id: string;
  name: string;
  category: string;
  locationDetail?: string | null;
  taskDescription?: string | null;
  qrCodeToken?: string;
}

interface PatrolLogItem {
  id: string;
  checkpointId: string;
  scannedAt: string;
  officerName?: string;
  statusResult?: string;
}

export const PatrolActivePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const division = normalizeDivision(user?.division, user?.role);

  const [checkpoints, setCheckpoints] = useState<CheckpointItem[]>([]);
  const [todayLogs, setTodayLogs] = useState<PatrolLogItem[]>([]);
  const [filterCategory, setFilterCategory] = useState<'ALL' | 'Security' | 'Cleaning Service'>(
    division === 'CLEANING' ? 'Cleaning Service' : division === 'SECURITY' ? 'Security' : 'ALL',
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const siteId = user?.siteId || '';
      const [cpList, patrolList, cleaningList] = await Promise.all([
        siteId ? checkpointsApi.getBySite(siteId) : Promise.resolve([]),
        patrolApi.getLogs(siteId || undefined, 100),
        cleaningApi.getChecklists(siteId || undefined, 100),
      ]);

      setCheckpoints(Array.isArray(cpList) ? cpList : []);

      // Filter logs for today in Asia/Jakarta (WIB)
      const todayWib = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta',
      }).format(new Date());

      const normalizedLogs: PatrolLogItem[] = [
        ...(Array.isArray(patrolList) ? patrolList : []).map((log: any) => ({
          id: log.id,
          checkpointId: log.checkpointId,
          scannedAt: log.scannedAt,
          officerName: log.officerName,
          statusResult: log.statusResult,
        })),
        ...(Array.isArray(cleaningList) ? cleaningList : []).map((item: any) => ({
          id: item.id,
          checkpointId: item.checkpointId,
          scannedAt: item.inspectedAt,
          officerName: item.officerName,
          statusResult: 'Selesai',
        })),
      ];

      const filteredLogs = normalizedLogs.filter((log) => {
        if (!log?.scannedAt) return false;
        const logDateWib = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Jakarta',
        }).format(new Date(log.scannedAt));
        return logDateWib === todayWib;
      });

      setTodayLogs(filteredLogs);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Gagal memuat daftar checkpoint hari ini.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.siteId]);

  const latestLogByCheckpoint = useMemo(() => {
    const map = new Map<string, PatrolLogItem>();
    for (const log of todayLogs) {
      if (!log.checkpointId) continue;
      const existing = map.get(log.checkpointId);
      if (!existing || new Date(log.scannedAt) > new Date(existing.scannedAt)) {
        map.set(log.checkpointId, log);
      }
    }
    return map;
  }, [todayLogs]);

  const filteredCheckpoints = useMemo(() => {
    if (filterCategory === 'ALL') return checkpoints;
    return checkpoints.filter((cp) =>
      (cp.category || '').toLowerCase().includes(filterCategory === 'Security' ? 'security' : 'clean'),
    );
  }, [checkpoints, filterCategory]);

  const scannedCount = useMemo(() => {
    return filteredCheckpoints.filter((cp) => latestLogByCheckpoint.has(cp.id)).length;
  }, [filteredCheckpoints, latestLogByCheckpoint]);

  const totalCount = filteredCheckpoints.length;
  const progressPct = totalCount > 0 ? Math.round((scannedCount / totalCount) * 100) : 0;

  const formatWibTime = (iso: string) => {
    try {
      return (
        new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Jakarta',
          hour12: false,
        }).format(new Date(iso)) + ' WIB'
      );
    } catch {
      return '-';
    }
  };

  return (
    <div className="min-h-screen bg-[#E5E9EE] flex flex-col font-sans pb-24 text-slate-800">
      <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-2.5 border-b border-slate-300/60 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="p-2 rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Kembali ke Beranda"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <h1 className="font-extrabold text-sm text-slate-800 tracking-tight">
            {division === 'CLEANING' ? 'Zona Kebersihan Aktif' : 'Patroli Aktif'}
          </h1>
          <p className="text-[10px] text-slate-500 font-medium">Progress Rute Hari Ini</p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={isLoading}
          className="p-2 rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Muat Ulang"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <OfflineStatusBar />

      <main className="px-4 pt-4 max-w-md mx-auto w-full space-y-4">
        {/* Progress Summary Card */}
        <SurfaceCard className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ketercapaian Rute Hari Ini
              </span>
              <div className="text-xl font-black text-slate-900 mt-0.5">
                {scannedCount} / {totalCount}{' '}
                <span className="text-xs font-semibold text-slate-500">Checkpoint</span>
              </div>
            </div>
            <StatusBadge variant={progressPct === 100 && totalCount > 0 ? 'success' : 'info'} dot>
              {progressPct}% Selesai
            </StatusBadge>
          </div>

          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <SkeuomorphicButton
            type="button"
            variant="primary"
            className="w-full"
            icon={QrCode}
            onClick={() => navigate('/patrol-scan')}
          >
            Buka Scan Patroli (QR)
          </SkeuomorphicButton>
        </SurfaceCard>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2">
          {(['ALL', 'Security', 'Cleaning Service'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCategory(cat)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition min-h-[40px] ${
                filterCategory === cat
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {cat === 'ALL' ? 'Semua Pos' : cat}
            </button>
          ))}
        </div>

        {errorMsg && (
          <SurfaceCard className="p-3 bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
            {errorMsg}
          </SurfaceCard>
        )}

        {/* Checkpoint List */}
        {isLoading ? (
          <SurfaceCard className="p-6 text-center text-xs text-slate-500">
            Memuat daftar checkpoint hari ini...
          </SurfaceCard>
        ) : filteredCheckpoints.length === 0 ? (
          <SurfaceCard className="p-6 text-center text-xs text-slate-500">
            Belum ada checkpoint terdaftar untuk kategori/site ini.
          </SurfaceCard>
        ) : (
          <div className="space-y-2.5">
            {filteredCheckpoints.map((cp, index) => {
              const lastLog = latestLogByCheckpoint.get(cp.id);
              const isDone = !!lastLog;
              const isCleaning = (cp.category || '').toLowerCase().includes('clean');

              return (
                <SurfaceCard
                  key={cp.id}
                  className={`p-3.5 flex items-center justify-between gap-3 border ${
                    isDone ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isDone
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-sky-50 text-sky-600 border border-sky-100'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : isCleaning ? (
                        <Sparkles className="w-4 h-4" />
                      ) : (
                        <Shield className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-400">#{index + 1}</span>
                        <h3 className="text-xs font-extrabold text-slate-900 truncate">{cp.name}</h3>
                      </div>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{cp.locationDetail || cp.category}</span>
                      </p>
                      {isDone && lastLog ? (
                        <p className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>
                            Ter-scan {formatWibTime(lastLog.scannedAt)}
                            {lastLog.officerName ? ` • ${lastLog.officerName}` : ''}
                          </span>
                        </p>
                      ) : (
                        <p className="text-[10px] font-medium text-amber-700 mt-1">
                          Belum di-scan hari ini
                        </p>
                      )}
                    </div>
                  </div>

                  <StatusBadge variant={isDone ? 'success' : 'warning'}>
                    {isDone ? 'Selesai' : 'Pending'}
                  </StatusBadge>
                </SurfaceCard>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
