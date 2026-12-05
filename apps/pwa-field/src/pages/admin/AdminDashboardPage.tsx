import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { LiveTrackingMap } from '../../components/tracking/LiveTrackingMap';
import { apiClient } from '../../services/api';
import { Users, Clock, ShieldCheck, AlertTriangle, ArrowRight } from 'lucide-react';

export const AdminDashboardPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [preflight, setPreflight] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const now = new Date();
    Promise.all([
      apiClient.get('/dashboard/summary').catch(() => ({ data: null })),
      apiClient
        .get('/payroll/preflight', {
          params: { month: now.getMonth() + 1, year: now.getFullYear() },
        })
        .catch(() => ({ data: null })),
    ])
      .then(([sumRes, preRes]) => {
        setSummary(sumRes.data);
        setPreflight(preRes.data);
      })
      .catch((err) => setError(err?.message || 'Gagal memuat ringkasan'));
  }, []);

  const cards = [
    { label: 'Total Personil Aktif', value: summary?.totalPersonnel ?? '-', icon: Users, accent: 'text-[#D4A84B]' },
    { label: 'Hadir Hari Ini', value: summary?.presentToday ?? '-', icon: Clock, accent: 'text-[#34C759]' },
    { label: 'Scan Pos Hari Ini', value: summary?.patrolScansToday ?? '-', icon: ShieldCheck, accent: 'text-[#3B82F6]' },
    { label: 'Alarm SOS Aktif', value: summary?.activeSosCount ?? 0, icon: AlertTriangle, accent: 'text-[#FF3B30]' },
  ];

  return (
    <UnifiedShell title="Ringkasan Operasional Hari Ini">
      <div className="space-y-6">
        {error && (
          <div className="p-3 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-xs text-[#FF3B30]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 flex items-center justify-between"
              >
                <div>
                  <p className="text-xs text-[#A1A1A6]">{c.label}</p>
                  <p className="text-2xl font-semibold text-[#F5F5F7] mt-1 tabular-nums">{c.value}</p>
                </div>
                <div className={`w-10 h-10 rounded-[10px] bg-[#242428] flex items-center justify-center ${c.accent}`}>
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F5F7]">Perlu Dibereskan Sebelum Tutup Buku</h2>
              <p className="text-xs text-[#A1A1A6]">
                Ringkasan anomali absensi, patroli, dan kasbon bulan berjalan.
              </p>
            </div>
            <Link
              to="/gaji"
              className="px-3 py-2 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold flex items-center gap-1.5"
            >
              Buka Gaji & Daftar Cek <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32]">
              <p className="text-[#A1A1A6]">Lupa Absen Pulang</p>
              <p className="text-lg font-semibold text-[#FFD60A] mt-1 tabular-nums">
                {preflight?.forgotClockOutCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32]">
              <p className="text-[#A1A1A6]">Scan Perlu Ditinjau</p>
              <p className="text-lg font-semibold text-[#FF3B30] mt-1 tabular-nums">
                {preflight?.fraudFlagCount ?? 0}
              </p>
            </div>
            <div className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32]">
              <p className="text-[#A1A1A6]">Kasbon Aktif</p>
              <p className="text-lg font-semibold text-[#F5F5F7] mt-1 tabular-nums">
                {preflight?.activeLoansCount ?? 0}
              </p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#F5F5F7]">Live Tracking Petugas (On-Duty)</h2>
            <Link to="/patroli" className="text-xs text-[#D4A84B] hover:underline">
              Lihat Detail Patroli
            </Link>
          </div>
          <LiveTrackingMap />
        </div>
      </div>
    </UnifiedShell>
  );
};

export default AdminDashboardPage;
