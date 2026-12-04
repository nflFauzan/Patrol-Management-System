import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  Bell,
  MapPin,
  Building2,
  CheckCircle2,
  ChevronRight,
  AlertTriangle,
  Clock,
  QrCode,
  Calendar,
  User,
  FileText,
  Home,
  Sparkles,
  Car,
  ClipboardCheck,
} from 'lucide-react';
import { Attendance } from '@patrol/types';
import { attendanceApi, checkpointsApi, driverApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSosListener } from '../context/SosListenerContext';
import {
  ActivityFeedItem,
  fetchDivisionActivities,
  getDivisionBadgeLabel,
  getTimeGreetingWib,
  isSupervisorRank,
  normalizeDivision,
} from '../utils/activityFeed';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { OfflineStatusBar } from '../components/OfflineStatusBar';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { pushSupported, pushPermission, enableBackgroundPush } = useSosListener();

  const division = normalizeDivision(user?.division, user?.role);
  const isSupervisor = isSupervisorRank(user);
  const divisionBadge = getDivisionBadgeLabel(user?.division, user?.securityRank, user?.role);
  const displayName = user?.fullName || user?.username || 'Petugas Lapangan';

  const [activeAttendance, setActiveAttendance] = useState<Attendance | null>(null);
  const [divisionCheckpoints, setDivisionCheckpoints] = useState<number>(0);
  const [recentActivities, setRecentActivities] = useState<ActivityFeedItem[]>([]);
  const [isLoadingActivities, setIsLoadingActivities] = useState<boolean>(true);
  const [activeTripPlate, setActiveTripPlate] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'beranda' | 'tugas' | 'laporan' | 'profil'>('beranda');

  useEffect(() => {
      const loadDashboardData = async () => {
        setIsLoadingActivities(true);
        try {
            const [todayRes, cpsRes, actsRes, tripRes] = await Promise.allSettled([
              attendanceApi.getTodayStatus(),
              user?.siteId ? checkpointsApi.getBySite(user.siteId) : Promise.resolve([]),
              fetchDivisionActivities(user, { limit: 10 }),
              division === 'DRIVER' ? driverApi.getActiveTrip() : Promise.resolve(null),
            ]);

            if (todayRes.status === 'fulfilled' && todayRes.value?.clockInTime) {
              setActiveAttendance(todayRes.value);
            }

              if (cpsRes.status === 'fulfilled' && Array.isArray(cpsRes.value)) {
                const allCps = cpsRes.value;
                const matchingCps = allCps.filter((cp: any) => {
                  const cat = String(cp?.category || '').toLowerCase();
                  if (division === 'CLEANING') return cat.includes('clean');
                  if (division === 'SECURITY') return !cat.includes('clean');
                  return true;
                });
                setDivisionCheckpoints(matchingCps.length);
              }

              if (actsRes.status === 'fulfilled' && Array.isArray(actsRes.value)) {
                setRecentActivities(actsRes.value);
              } else {
                setRecentActivities([]);
              }

              if (tripRes.status === 'fulfilled' && tripRes.value?.vehiclePlateNumber) {
                setActiveTripPlate(tripRes.value.vehiclePlateNumber);
              } else {
                setActiveTripPlate(null);
              }
            } finally {
              setIsLoadingActivities(false);
            }
          };

  loadDashboardData();
}, [user, division]);

const isClockedIn = !!(activeAttendance && activeAttendance.clockInTime && !activeAttendance.clockOutTime);
const isClockedOutToday = !!(activeAttendance && activeAttendance.clockInTime && activeAttendance.clockOutTime);

  const attendanceStatusText = isClockedOutToday
    ? 'Sudah Pulang'
    : isClockedIn
      ? 'Sedang Shift'
      : 'Belum Absen';

  const attendanceStatusVariant: 'success' | 'warning' | 'info' = isClockedOutToday
    ? 'info'
    : isClockedIn
      ? 'success'
      : 'warning';

  const clockInLabel = activeAttendance?.clockInTime
    ? new Date(activeAttendance.clockInTime).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
    : '-';

  const handlePrimaryWorkflow = () => {
    if (division === 'DRIVER') {
      navigate('/driver-trip');
    } else if (division === 'STAFF') {
      navigate('/staff-activity');
    } else {
      navigate('/patrol-active');
    }
  };

    const handleScanOrTaskAction = () => {
      if (division === 'DRIVER') {
        navigate('/driver-trip');
      } else if (division === 'STAFF') {
        navigate('/staff-activity');
      } else {
        navigate('/patrol-scan');
      }
    };

    const heroTitle =
      division === 'CLEANING'
        ? 'Tugas Kebersihan Hari Ini'
        : division === 'DRIVER'
          ? 'Perjalanan Armada'
          : division === 'STAFF'
            ? 'Aktivitas Staff Operasional'
            : 'Patroli Aktif';

    const heroSubtitle =
      division === 'CLEANING'
        ? `${divisionCheckpoints} Zona Sanitasi Terdaftar • Lihat Progress`
        : division === 'DRIVER'
          ? activeTripPlate
            ? `Trip Aktif: ${activeTripPlate} • Kelola Rute`
            : 'Siap Jalan • Catat Perjalanan Baru'
          : division === 'STAFF'
            ? 'Catat & pantau laporan pekerjaan harian Anda'
            : `${divisionCheckpoints} Pos Patroli Terdaftar • Lihat Progress`;

    const secondStatLabel =
      division === 'CLEANING'
        ? 'Zona Sanitasi'
        : division === 'DRIVER'
          ? 'Status Armada'
          : division === 'STAFF'
            ? 'Laporan Terakhir'
            : 'Pos Patroli';

    const secondStatValue =
      division === 'DRIVER'
        ? activeTripPlate
          ? 'Di Jalan'
          : 'Siaga'
        : division === 'STAFF'
          ? `${recentActivities.length}`
          : `${divisionCheckpoints}`;

    const secondNavLabel =
      division === 'CLEANING'
        ? 'Kebersihan'
        : division === 'DRIVER'
          ? 'Armada'
          : division === 'STAFF'
            ? 'Aktivitas'
            : 'Patroli';

    const siteDisplay = user?.siteName || 'Lokasi Tugas';

    return (
        <div className="w-full min-h-screen bg-[#E5E9EE] pb-28 text-slate-800 font-sans">
          {/* Top Header App Bar */}
                <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-2.5 border-b border-slate-300/60 flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-sky-700 flex items-center justify-center text-white shadow-soft-xs border border-white/40 shrink-0">
                      <Shield className="w-4 h-4 fill-white/20" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-extrabold text-sm text-slate-900 tracking-tight block truncate">
                        Portal Lapangan
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 block truncate">
                        PT Berdikari Maju Selaras
                      </span>
                    </div>
                  </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        <span className="text-[10px] font-bold bg-slate-900 text-white rounded-lg px-2.5 py-1.5 uppercase tracking-wider shadow-xs whitespace-nowrap">
                          {divisionBadge}
                        </span>

                        <button
                          type="button"
                          onClick={() => navigate('/activity-history')}
                          className="relative w-11 h-11 flex items-center justify-center rounded-xl bg-white border border-slate-300/80 shadow-skeuo-button-secondary text-slate-700 hover:text-slate-900 active:scale-95 transition"
                          aria-label="Riwayat Kegiatan dan Notifikasi"
                        >
                          <Bell className="w-4 h-4" />
                        </button>
                      </div>
                    </header>

                    {/* Offline Status & Pending Sync Bar */}
                    <OfflineStatusBar />

                    {/* Main Content Area */}
                    <main className="px-4 pt-4 space-y-4 max-w-md mx-auto">
                      {/* Hero Greeting Section */}
                      <div className="pt-1">
                        <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                          {getTimeGreetingWib()}, {displayName}
                        </h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Pastikan Anda sudah absen masuk dan mengikuti SOP shift hari ini.
                        </p>
                      </div>

                      {/* 2x2 Operational Stat Grid */}
                      <div className="grid grid-cols-2 gap-3">
                        {/* Card 1: Lokasi Tugas */}
                        <SurfaceCard className="p-3.5 flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                            <Building2 className="w-4 h-4" />
                          </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500">Lokasi Tugas</p>
                              <p className="text-xs font-extrabold text-slate-800 tracking-tight truncate">
                                {siteDisplay}
                              </p>
                            </div>
                        </SurfaceCard>

                        {/* Card 2: Role-specific Operational Metric */}
                        <SurfaceCard className="p-3.5 flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                            {division === 'DRIVER' ? (
                              <Car className="w-4 h-4" />
                            ) : division === 'CLEANING' ? (
                              <Sparkles className="w-4 h-4" />
                            ) : (
                              <MapPin className="w-4 h-4" />
                            )}
                          </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500">{secondStatLabel}</p>
                              <p className="text-base font-extrabold text-slate-800 tracking-tight truncate">
                                {secondStatValue}
                              </p>
                            </div>
                        </SurfaceCard>

                        {/* Card 3: Jam Masuk Hari Ini */}
                        <SurfaceCard className="p-3.5 flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-slate-500">Jam Masuk</p>
                              <p className="text-sm font-extrabold text-slate-800 tracking-tight truncate">
                                {clockInLabel}
                              </p>
                            </div>
                        </SurfaceCard>

                        {/* Card 4: Status Kehadiran (Consistent with Shift Badge) */}
                        <SurfaceCard className="p-3.5 flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-slate-500">Status Absen</p>
                                <p className="text-sm font-extrabold text-emerald-700 tracking-tight truncate">
                                  {attendanceStatusText}
                                </p>
                              </div>
                            </SurfaceCard>
                          </div>

                          {/* Primary Role Hero Pill Card */}
                          <button
                            type="button"
                            onClick={handlePrimaryWorkflow}
                            className="w-full min-h-[64px] p-3.5 rounded-2xl bg-gradient-to-r from-sky-500 via-sky-600 to-sky-700 text-white shadow-sky-glow border-t border-white/30 border-b border-sky-800 flex items-center justify-between transition hover:brightness-105 active:scale-[0.99]"
                          >
                                <div className="flex items-center space-x-3 min-w-0">
                                  <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-white border border-white/30 shrink-0">
                                    {division === 'CLEANING' ? (
                                      <Sparkles className="w-4 h-4" />
                                    ) : division === 'DRIVER' ? (
                                      <Car className="w-4 h-4" />
                                    ) : division === 'STAFF' ? (
                                      <ClipboardCheck className="w-4 h-4" />
                                    ) : (
                                      <Shield className="w-4 h-4" />
                                    )}
                                  </div>
                                    <div className="text-left min-w-0">
                                      <div className="text-xs font-extrabold tracking-wide truncate">{heroTitle}</div>
                                      <div className="text-[11px] text-sky-100 font-medium truncate">{heroSubtitle}</div>
                                    </div>
                                  </div>
                                    <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                                      <ChevronRight className="w-4 h-4 text-white" />
                                    </div>
                                  </button>

                                  {pushSupported && pushPermission !== 'granted' && (
                                    <button
                                      type="button"
                                      onClick={enableBackgroundPush}
                                      className="w-full min-h-[52px] px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 flex items-center justify-between text-left transition gap-2"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <Bell className="w-4 h-4 text-amber-600 shrink-0" />
                                            <div className="min-w-0">
                                              <div className="text-xs font-bold text-amber-900">Aktifkan Notifikasi Darurat SOS</div>
                                              <div className="text-[10px] text-amber-700">
                                                Terima peringatan darurat meski layar terkunci
                                              </div>
                                            </div>
                                          </div>
                                            <span className="text-[10px] font-bold px-2.5 py-1.5 rounded-lg bg-amber-600 text-white shrink-0 whitespace-nowrap">
                                              Aktifkan
                                            </span>
                                          </button>
        )}

                                          {/* Primary Operational Action Grid */}
                                          <SurfaceCard className="p-4 space-y-3">
                                              <div className="flex items-center justify-between gap-2 pb-1">
                                                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                                  Menu Tugas Utama
                                                </h2>
                                                  <StatusBadge
                                                    variant={attendanceStatusVariant}
                                                    dot={true}
                                                    className="whitespace-nowrap shrink-0"
                                                  >
                                                    {attendanceStatusText}
                                                  </StatusBadge>
                                              </div>

                                              <div className="grid grid-cols-2 gap-2.5">
                                                {/* Action 1: Absen Masuk / Pulang */}
                                                {!isClockedIn ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => navigate('/clock-in')}
                                                    className="min-h-[72px] p-3 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 text-white font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-soft-xs border-t border-white/30 active:scale-95 transition"
                                                  >
                                                    <Clock className="w-5 h-5" />
                                                    <span>Absen Masuk</span>
                                                  </button>
                                                ) : (
                                                  <button
                                                    type="button"
                                                    onClick={() => navigate('/clock-out')}
                                                    className="min-h-[72px] p-3 rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 text-white font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-soft-xs border-t border-white/30 active:scale-95 transition"
                                                  >
                                                    <Clock className="w-5 h-5" />
                                                    <span>Absen Pulang</span>
                                                  </button>
                                                )}

                                                {/* Action 2: Division Primary Work Action */}
                                                <button
                                                  type="button"
                                                  onClick={handleScanOrTaskAction}
                                                  className="min-h-[72px] p-3 rounded-xl bg-gradient-to-b from-sky-500 to-sky-600 text-white font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-soft-xs border-t border-white/30 active:scale-95 transition"
                                                >
                                                  {division === 'DRIVER' ? (
                                                    <>
                                                      <Car className="w-5 h-5" />
                                                      <span>Log Perjalanan</span>
                                                    </>
                                                  ) : division === 'STAFF' ? (
                                                    <>
                                                      <ClipboardCheck className="w-5 h-5" />
                                                      <span>Catat Aktivitas</span>
                                                    </>
                                                  ) : division === 'CLEANING' ? (
                                                    <>
                                                      <Sparkles className="w-5 h-5" />
                                                      <span>Scan Zona Bersih</span>
                                                    </>
                                                  ) : (
                                                    <>
                                                      <QrCode className="w-5 h-5" />
                                                      <span>Scan Patroli</span>
                                                    </>
                                                  )}
                                                </button>

                                                {/* Action 3: Riwayat Absen */}
                                                <button
                                                  type="button"
                                                  onClick={() => navigate('/attendance-history')}
                                                  className="min-h-[72px] p-3 rounded-xl bg-white border border-slate-200/90 text-slate-700 font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-skeuo-button-secondary hover:bg-slate-50 active:scale-95 transition"
                                                >
                                                  <Calendar className="w-5 h-5 text-sky-600" />
                                                  <span>Riwayat Absen</span>
                                                </button>

                                                {/* Action 4: Panic Button SOS */}
                                                <button
                                                  type="button"
                                                  onClick={() => navigate('/panic')}
                                                  className="min-h-[72px] p-3 rounded-xl bg-gradient-to-b from-rose-500 to-rose-600 text-white font-bold text-xs flex flex-col items-center justify-center gap-1.5 shadow-soft-xs border-t border-white/30 active:scale-95 transition"
                                                >
                                                  <AlertTriangle className="w-5 h-5 text-white" />
                                                  <span>Panic SOS</span>
                                                </button>
                                              </div>

                                              {isSupervisor && (
                                                <button
                                                  type="button"
                                                  onClick={() => navigate('/commander-report')}
                                                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-between hover:bg-slate-800 active:scale-[0.99] transition"
                                                >
                                                  <span className="flex items-center gap-2">
                                                    <FileText className="w-4 h-4 text-sky-400" />
                                                    <span>Buat Laporan Supervisi Regu</span>
                                                  </span>
                                                  <ChevronRight className="w-4 h-4 text-slate-400" />
                                                </button>
                                              )}
                                          </SurfaceCard>

                                          {/* Real Recent Activity Feed */}
                                          <SurfaceCard className="p-4 space-y-3">
                                            <div className="flex items-center justify-between pb-1">
                                              <h2 className="text-xs font-bold text-slate-800">Aktivitas Terbaru</h2>
                                              <button
                                                type="button"
                                                onClick={() => navigate('/activity-history')}
                                                className="min-h-[36px] px-2 text-[11px] font-bold text-sky-700 hover:text-sky-900 flex items-center space-x-0.5"
                                              >
                                                <span>Lihat Semua</span>
                                                <ChevronRight className="w-3 h-3" />
                                              </button>
                                            </div>

                                                {isLoadingActivities ? (
                                                  <div className="py-6 text-center text-xs text-slate-500">
                                                    Memuat aktivitas terbaru...
                                                  </div>
                                                  ) : recentActivities.length === 0 ? (
                                                  <div className="py-6 px-3 rounded-xl bg-slate-50 border border-slate-200/70 text-center space-y-1">
                                                    <p className="text-xs font-bold text-slate-600">
                                                      Belum ada aktivitas tercatat hari ini
                                                    </p>
                                                    <p className="text-[11px] text-slate-500">
                                                      Laporan tugas yang Anda kirim akan langsung tampil di sini.
                                                    </p>
                                                  </div>
                                                    ) : (
                                                    <div className="space-y-2.5">
                                                      {recentActivities.slice(0, 3).map((act) => (
                                                        <button
                                                          key={act.id}
                                                          type="button"
                                                          onClick={() => navigate('/activity-history')}
                                                          className="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/80 hover:bg-slate-100 border border-slate-200/70 transition"
                                                        >
                                                          <div className="flex items-center space-x-3 min-w-0">
                                                            <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
                                                              <CheckCircle2 className="w-4 h-4" />
                                                            </div>
                                                            <div className="min-w-0">
                                                              <p className="text-xs font-bold text-slate-800 truncate">{act.title}</p>
                                                              <p className="text-[10px] text-slate-500 truncate">{act.subtitle}</p>
                                                            </div>
                                                          </div>
                                                          <StatusBadge variant={act.statusVariant} className="shrink-0 whitespace-nowrap">
                                                            {act.statusLabel}
                                                          </StatusBadge>
                                                        </button>
                                                      ))}
                                                    </div>
          )}
                                                </SurfaceCard>
                                              </main>

                                                {/* Pinned Bottom Navigation Bar */}
                                                <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-soft-lg px-2 py-1 pb-[env(safe-area-inset-bottom)] flex items-center justify-around max-w-md mx-auto">
                                                  <button
                                                    type="button"
                                                    onClick={() => setActiveTab('beranda')}
                                                    className={`flex-1 min-h-[48px] py-1 flex flex-col items-center justify-center space-y-0.5 transition ${activeTab === 'beranda' ? 'text-sky-600' : 'text-slate-500 hover:text-slate-700'
                                                      }`}
                                                  >
                                                    <Home className="w-5 h-5" />
                                                    <span className="text-[10px] font-bold">Beranda</span>
                                                  </button>

                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setActiveTab('tugas');
                                                      handlePrimaryWorkflow();
                                                    }}
                                                    className={`flex-1 min-h-[48px] py-1 flex flex-col items-center justify-center space-y-0.5 transition ${activeTab === 'tugas' ? 'text-sky-600' : 'text-slate-500 hover:text-slate-700'
                                                      }`}
                                                  >
                                                    {division === 'DRIVER' ? (
                                                      <Car className="w-5 h-5" />
                                                    ) : division === 'CLEANING' ? (
                                                      <Sparkles className="w-5 h-5" />
                                                    ) : (
                                                      <Shield className="w-5 h-5" />
                                                    )}
                                                    <span className="text-[10px] font-bold">{secondNavLabel}</span>
                                                  </button>

                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setActiveTab('laporan');
                                                      navigate('/activity-history');
                                                    }}
                                                    className={`flex-1 min-h-[48px] py-1 flex flex-col items-center justify-center space-y-0.5 transition ${activeTab === 'laporan' ? 'text-sky-600' : 'text-slate-500 hover:text-slate-700'
                                                      }`}
                                                  >
                                                    <FileText className="w-5 h-5" />
                                                    <span className="text-[10px] font-bold">Riwayat</span>
                                                  </button>

                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setActiveTab('profil');
                                                      navigate('/profile');
                                                    }}
                                                    className={`flex-1 min-h-[48px] py-1 flex flex-col items-center justify-center space-y-0.5 transition ${activeTab === 'profil' ? 'text-sky-600' : 'text-slate-500 hover:text-slate-700'
                                                      }`}
                                                  >
                                                    <User className="w-5 h-5" />
                                                    <span className="text-[10px] font-bold">Profil</span>
                                                  </button>
                                                </nav>
                                            </div>
                                            );
};
