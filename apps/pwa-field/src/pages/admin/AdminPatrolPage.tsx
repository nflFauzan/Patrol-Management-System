import React, { useEffect, useState } from 'react';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { LiveTrackingMap } from '../../components/tracking/LiveTrackingMap';
import { apiClient } from '../../services/api';
import { ShieldAlert, CheckCircle2, Clock } from 'lucide-react';

type TabKey = 'tracking' | 'timeline' | 'handover' | 'review';

export const AdminPatrolPage: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('tracking');
  const [logs, setLogs] = useState<any[]>([]);
  const [handovers, setHandovers] = useState<any[]>([]);
  const [reviewQueue, setReviewQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    if (tab === 'timeline') {
      apiClient
        .get('/patrol/logs', { params: { limit: 40 } })
        .then((res) => setLogs(Array.isArray(res.data) ? res.data : res.data?.data || []))
        .catch(() => setLogs([]))
        .finally(() => setLoading(false));
    } else if (tab === 'handover') {
      apiClient
        .get('/handovers')
        .then((res) => setHandovers(Array.isArray(res.data) ? res.data : []))
        .catch(() => setHandovers([]))
        .finally(() => setLoading(false));
    } else if (tab === 'review') {
      apiClient
        .get('/patrol/review-queue')
        .then((res) => setReviewQueue(Array.isArray(res.data) ? res.data : []))
        .catch(() => setReviewQueue([]))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [tab]);

  const handleReviewHandover = async (id: string) => {
    await apiClient.patch(`/handovers/${id}/review`);
    setHandovers((prev) => prev.map((h) => (h.id === id ? { ...h, status: 'REVIEWED' } : h)));
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'tracking', label: 'Live Tracking & Peta' },
    { key: 'timeline', label: 'Timeline' },
    { key: 'handover', label: 'Serah Terima Shift' },
    { key: 'review', label: 'Perlu Ditinjau' },
  ];

  return (
    <UnifiedShell title="Patroli & Tugas Lapangan">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-[#2E2E32] pb-3">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold transition ${
                tab === t.key
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'tracking' && <LiveTrackingMap />}

        {tab === 'timeline' && (
          <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4">
            {loading ? (
              <p className="text-xs text-[#A1A1A6]">Memuat timeline...</p>
            ) : logs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B6B70]">
                Belum ada catatan patroli pada rentang ini.
              </div>
            ) : (
              <div className="space-y-3 border-l-2 border-[#2E2E32] pl-4">
                {logs.map((log) => (
                  <div key={log.id} className="bg-[#111113] border border-[#2E2E32] rounded-[10px] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#F5F5F7]">
                        {log.officerName || log.fullName || 'Petugas'} — {log.checkpointName || 'Pos Patroli'}
                      </span>
                      <span className="text-xs text-[#A1A1A6] flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        {log.scannedAt ? new Date(log.scannedAt).toLocaleString('id-ID') : '-'}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1A6] mt-1">{log.statusResult || log.notes || 'Aman'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'handover' && (
          <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3">
            {loading ? (
              <p className="text-xs text-[#A1A1A6]">Memuat catatan serah terima...</p>
            ) : handovers.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6B6B70]">Belum ada catatan serah terima shift.</p>
            ) : (
              handovers.map((h) => (
                <div key={h.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#F5F5F7]">
                      [{h.division}] Shift {h.shiftName} — {h.siteName || 'Site'}
                    </p>
                    <p className="text-xs text-[#A1A1A6] mt-0.5">
                      Penyerah: {h.outgoingName || '-'} • Penerima: {h.incomingName || 'Menunggu konfirmasi'}
                    </p>
                    {h.generalNotes && <p className="text-xs text-[#A1A1A6] mt-1">{h.generalNotes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[11px] bg-[#242428] text-[#D4A84B]">
                      {h.status}
                    </span>
                    {h.status !== 'REVIEWED' && (
                      <button
                        type="button"
                        onClick={() => handleReviewHandover(h.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Tinjau
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'review' && (
          <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3">
            {loading ? (
              <p className="text-xs text-[#A1A1A6]">Memuat daftar tinjauan...</p>
            ) : reviewQueue.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6B6B70]">
                Tidak ada scan pos dengan anomali saat ini.
              </p>
            ) : (
              reviewQueue.map((item) => (
                <div key={item.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#FF3B30]/30 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-[#F5F5F7] flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-[#FF3B30]" />
                      {item.officerName} — {item.checkpointName}
                    </p>
                    <p className="text-xs text-[#A1A1A6] mt-0.5">
                      {item.siteName} • Kecepatan: {item.travelVelocityMps ?? '-'} m/s • Flag: {(item.fraudFlags || []).join(', ')}
                    </p>
                  </div>
                  <span className="text-xs text-[#A1A1A6] tabular-nums">
                    {new Date(item.scannedAt).toLocaleString('id-ID')}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </UnifiedShell>
  );
};

export default AdminPatrolPage;
