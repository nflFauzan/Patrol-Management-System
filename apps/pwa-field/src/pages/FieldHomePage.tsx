import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UnifiedShell } from '../components/layout/UnifiedShell';
import { useAuth } from '../context/AuthContext';
import { useLiveLocationTracker } from '../hooks/useLiveLocationTracker';
import { apiClient } from '../services/api';
import { Clock, QrCode, RefreshCw, Truck, Sparkles, Radio, AlertCircle } from 'lucide-react';

export const FieldHomePage: React.FC = () => {
  const { user } = useAuth();
  const [todayAtt, setTodayAtt] = useState<any>(null);
  const [openIssues, setOpenIssues] = useState<any[]>([]);

  useEffect(() => {
    apiClient.get('/attendance/today').then((r) => setTodayAtt(r.data)).catch(() => setTodayAtt(null));
    if (user?.siteId) {
      apiClient
        .get('/handovers/open-issues', { params: { siteId: user.siteId } })
        .then((r) => setOpenIssues(r.data || []))
        .catch(() => setOpenIssues([]));
    }
  }, [user?.siteId]);

  const isClockedIn = Boolean(todayAtt && todayAtt.statusType === 1 && !todayAtt.clockOutAt);
  const trackingState = useLiveLocationTracker(isClockedIn, user?.siteId);
  const division = (user?.division || 'SECURITY').toUpperCase();

  const primaryTaskRoute =
    division === 'DRIVER'
      ? { to: '/driver-trip', label: 'Catat Perjalanan Armada', icon: Truck }
      : division === 'CLEANING'
        ? { to: '/cleaning-checklist', label: 'Checklist Kebersihan', icon: Sparkles }
        : { to: '/patrol-scan', label: 'Scan QR Pos Patroli', icon: QrCode };

  const TaskIcon = primaryTaskRoute.icon;

  return (
    <UnifiedShell title="Beranda Petugas">
      <div className="space-y-4">
        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-base font-semibold text-[#F5F5F7]">{user?.fullName || user?.username}</p>
              <p className="text-xs text-[#A1A1A6]">
                {user?.division} • {user?.siteName || 'Site Tugas'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap ${
                isClockedIn ? 'bg-[#34C759]/15 text-[#34C759]' : 'bg-[#242428] text-[#FFD60A]'
              }`}
            >
              {isClockedIn ? 'Sedang Bertugas' : 'Belum Absen'}
            </span>
          </div>

          {isClockedIn && (
            <div className="pt-2 border-t border-[#2E2E32] flex items-center gap-2 text-xs text-[#A1A1A6]">
              <Radio className={`w-3.5 h-3.5 ${trackingState === 'active' ? 'text-[#34C759]' : 'text-[#FFD60A]'}`} />
              <span>
                {trackingState === 'active'
                  ? 'Lokasi shift aktif terpantau Command Center'
                  : 'Menghubungkan pemantauan lokasi shift...'}
              </span>
            </div>
          )}
        </div>

        {openIssues.length > 0 && (
          <div className="bg-[#1A1A1D] border border-[#FFD60A]/40 rounded-[10px] p-3.5 text-xs space-y-1">
            <p className="font-semibold text-[#FFD60A] flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" /> Catatan dari Shift Sebelumnya
            </p>
            {openIssues.slice(0, 2).map((issue: any) => (
              <p key={issue.id} className="text-[#A1A1A6]">
                • Shift {issue.shiftName} ({issue.outgoingName}): {(issue.openIssues || []).map((o: any) => o.title).join(', ')}
              </p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Link
            to={isClockedIn ? '/clock-out' : '/clock-in'}
            className="min-h-[96px] bg-[#1A1A1D] border border-[#2E2E32] hover:border-[#D4A84B] rounded-[10px] p-4 flex flex-col justify-between"
          >
            <Clock className="w-6 h-6 text-[#D4A84B]" />
            <span className="text-sm font-semibold text-[#F5F5F7]">
              {isClockedIn ? 'Absen Pulang' : 'Absen Masuk'}
            </span>
          </Link>

          <Link
            to={primaryTaskRoute.to}
            className="min-h-[96px] bg-[#1A1A1D] border border-[#2E2E32] hover:border-[#D4A84B] rounded-[10px] p-4 flex flex-col justify-between"
          >
            <TaskIcon className="w-6 h-6 text-[#D4A84B]" />
            <span className="text-sm font-semibold text-[#F5F5F7]">{primaryTaskRoute.label}</span>
          </Link>

          <Link
            to="/handover"
            className="min-h-[96px] bg-[#1A1A1D] border border-[#2E2E32] hover:border-[#D4A84B] rounded-[10px] p-4 flex flex-col justify-between"
          >
            <RefreshCw className="w-6 h-6 text-[#34C759]" />
            <span className="text-sm font-semibold text-[#F5F5F7]">Serah Terima Shift</span>
          </Link>

          <Link
            to="/leave"
            className="min-h-[96px] bg-[#1A1A1D] border border-[#2E2E32] hover:border-[#D4A84B] rounded-[10px] p-4 flex flex-col justify-between"
          >
            <AlertCircle className="w-6 h-6 text-[#A1A1A6]" />
            <span className="text-sm font-semibold text-[#F5F5F7]">Ajukan Izin / Sakit</span>
          </Link>
        </div>
      </div>
    </UnifiedShell>
  );
};

export default FieldHomePage;
