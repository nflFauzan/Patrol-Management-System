import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Site } from '@patrol/types';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { AreaManagementPanel } from '../../components/admin/AreaManagementPanel';
import { useAuth } from '../../context/AuthContext';
import { apiClient, sitesApi } from '../../services/api';
import { CheckCircle2, AlertTriangle, Printer, UserCheck, Send, Shield } from 'lucide-react';

export const AdminAttendancePage: React.FC = () => {
  const [tab, setTab] = useState<'harian' | 'bereskan' | 'lembur'>('harian');
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    apiClient
      .get('/attendance/records', { params: { limit: 100 } })
      .then((res) => setRecords(res.data?.data || res.data || []))
      .catch(() => setRecords([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = records.filter((r) => {
    if (tab === 'bereskan') return r.statusType === 1 || r.approvalStatus === 'PENDING' || !r.isWithinGeofence;
    if (tab === 'lembur') return Number(r.overtimeMinutes || 0) > 0;
    return true;
  });

  return (
    <UnifiedShell title="Absensi Karyawan">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { k: 'harian', l: 'Harian' },
            { k: 'bereskan', l: 'Perlu Dibereskan' },
            { k: 'lembur', l: 'Lembur' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k as any)}
              className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold ${
                tab === t.k ? 'bg-[#D4A84B] text-[#0B0B0D]' : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6]'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#111113] text-[#A1A1A6] border-b border-[#2E2E32]">
              <tr>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Masuk</th>
                <th className="px-4 py-3">Pulang</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2E2E32]">
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[#A1A1A6]">Memuat data...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B6B70]">Tidak ada data pada tab ini.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-medium text-[#F5F5F7]">{r.fullName || r.personilName || '-'}</td>
                    <td className="px-4 py-3 text-[#A1A1A6] tabular-nums">{r.date || '-'}</td>
                    <td className="px-4 py-3 tabular-nums">{r.clockInTime || '-'}</td>
                    <td className="px-4 py-3 tabular-nums">{r.clockOutTime || 'Belum Pulang'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-[#242428] text-[#D4A84B]">
                        {r.statusLabel || r.approvalStatus || 'Tercatat'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </UnifiedShell>
  );
};

export const AdminSosPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);

  const load = () => {
    apiClient.get('/sos/logs').then((r) => setLogs(r.data?.data || r.data || [])).catch(() => setLogs([]));
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolve = async (id: string) => {
    await apiClient.post(`/sos/${id}/resolve`, { notes: 'Ditangani oleh Supervisor Command Center' });
    load();
  };

  return (
    <UnifiedShell title="Pusat Darurat SOS">
      <div className="space-y-3">
        {logs.length === 0 ? (
          <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-8 text-center text-xs text-[#6B6B70]">
            Belum ada riwayat alarm darurat SOS.
          </div>
        ) : (
          logs.map((a) => (
            <div key={a.id} className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#FF3B30]" />
                  {a.officerName || 'Petugas'} — {a.siteName || 'Lokasi'}
                </p>
                <p className="text-xs text-[#A1A1A6] mt-1">
                  Status: {a.alertStatus} • Koordinat: {a.latitude}, {a.longitude}
                </p>
              </div>
              {a.alertStatus === 'ACTIVE' && (
                <button
                  type="button"
                  onClick={() => handleResolve(a.id)}
                  className="min-h-[40px] px-4 rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Tandai Selesai
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </UnifiedShell>
  );
};

export const AdminLeavePage: React.FC = () => {
  const [items, setItems] = useState<any[]>([]);
  const load = () => {
    apiClient
      .get('/attendance/records', { params: { limit: 100 } })
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setItems(list.filter((r: any) => r.statusType === 3));
      })
      .catch(() => setItems([]));
  };
  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    await apiClient.patch(`/attendance/${id}/approval`, { status });
    load();
  };

  return (
    <UnifiedShell title="Izin & Cuti Karyawan">
      <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3">
        {items.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#6B6B70]">Belum ada pengajuan izin atau sakit.</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="text-sm font-medium text-[#F5F5F7]">{item.fullName || item.personilName}</p>
                <p className="text-[#A1A1A6]">{item.date} • {item.leaveReason || item.notes || 'Izin'}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#242428] text-[#D4A84B]">{item.approvalStatus || 'PENDING'}</span>
                <button
                  type="button"
                  onClick={() => handleDecision(item.id, 'APPROVED')}
                  className="px-3 py-1.5 rounded-lg bg-[#34C759]/20 text-[#34C759] font-medium"
                >
                  Setujui
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(item.id, 'REJECTED')}
                  className="px-3 py-1.5 rounded-lg bg-[#FF3B30]/20 text-[#FF3B30] font-medium"
                >
                  Tolak
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </UnifiedShell>
  );
};

const SITE_MANAGER_ROLES = new Set(['ADMIN_SUPER', 'ADMIN_AREA', 'OPS_MANAGER', 'SUPER_ADMIN']);

export const AdminLocationsPage: React.FC = () => {
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [checkpoints, setCheckpoints] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<'sites' | 'checkpoints'>('sites');

  const canManageSites = Boolean(user?.role && SITE_MANAGER_ROLES.has(user.role));

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sitesRes, checkpointsRes, usersRes] = await Promise.all([
        sitesApi.getAll(true),
        apiClient.get('/checkpoints').then((r) => r.data || []).catch(() => []),
        apiClient.get('/users').then((r) => r.data || []).catch(() => []),
      ]);
      setSites(Array.isArray(sitesRes) ? sitesRes : []);
      setCheckpoints(Array.isArray(checkpointsRes) ? checkpointsRes : []);
      setUsers(Array.isArray(usersRes) ? usersRes : []);
    } catch (err: any) {
      setLoadError(
        err?.response?.data?.message || err?.message || 'Gagal memuat data Area & Site dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checkpointsCount = useMemo(() => {
    const map: Record<string, number> = {};
    checkpoints.forEach((c) => {
      if (c.siteId) {
        map[c.siteId] = (map[c.siteId] || 0) + 1;
      }
    });
    return map;
  }, [checkpoints]);

  const personnelCount = useMemo(() => {
    const map: Record<string, number> = {};
    users.forEach((u) => {
      if (u.siteId) {
        map[u.siteId] = (map[u.siteId] || 0) + 1;
      }
    });
    return map;
  }, [users]);

  const handleCreateSite = async (payload: Partial<Site>): Promise<Site> => {
    const created = await sitesApi.create(payload);
    await loadData();
    return created;
  };

  const handleUpdateSite = async (id: string, payload: Partial<Site>): Promise<Site> => {
    const updated = await sitesApi.update(id, payload);
    await loadData();
    return updated;
  };

  const handleDeleteSite = async (id: string): Promise<void> => {
    await sitesApi.remove(id);
    await loadData();
  };

  return (
    <UnifiedShell title="Lokasi & Pos QR">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('sites')}
              className={`min-h-[44px] px-4 rounded-[10px] text-xs font-semibold transition ${
                tab === 'sites'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7]'
              }`}
            >
              Area &amp; Site ({sites.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('checkpoints')}
              className={`min-h-[44px] px-4 rounded-[10px] text-xs font-semibold transition ${
                tab === 'checkpoints'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7]'
              }`}
            >
              Pos &amp; Stiker QR ({checkpoints.length})
            </button>
          </div>
          {tab === 'checkpoints' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" /> Cetak Daftar Pos QR
            </button>
          )}
        </div>

        {tab === 'sites' ? (
          <AreaManagementPanel
            sites={sites}
            loading={loading}
            loadError={loadError}
            canManage={canManageSites}
            checkpointsCount={checkpointsCount}
            personnelCount={personnelCount}
            onRefresh={loadData}
            onCreateSite={handleCreateSite}
            onUpdateSite={handleUpdateSite}
            onDeleteSite={handleDeleteSite}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {checkpoints.map((cp) => (
              <div key={cp.id} className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 text-xs space-y-1">
                <p className="text-sm font-semibold text-[#F5F5F7]">{cp.name}</p>
                <p className="text-[#A1A1A6]">{cp.locationDetail || cp.siteName || '-'}</p>
                <p className="text-[#D4A84B] font-mono">Kode QR: {cp.qrCodeToken}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </UnifiedShell>
  );
};

export const AdminEmployeesPage: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [queue, setQueue] = useState<any[]>([]);
  const [tab, setTab] = useState<'list' | 'approval'>('list');

  const load = () => {
    apiClient.get('/users').then((r) => setUsers(r.data || [])).catch(() => setUsers([]));
    apiClient.get('/users/approval-queue').then((r) => setQueue(r.data || [])).catch(() => setQueue([]));
  };

  useEffect(() => {
    load();
  }, []);

  const handleApprove = async (id: string) => {
    await apiClient.post(`/users/${id}/approve`, {});
    load();
  };

  return (
    <UnifiedShell title="Data Karyawan">
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold ${
              tab === 'list' ? 'bg-[#D4A84B] text-[#0B0B0D]' : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6]'
            }`}
          >
            Semua Karyawan ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('approval')}
            className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold ${
              tab === 'approval' ? 'bg-[#D4A84B] text-[#0B0B0D]' : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6]'
            }`}
          >
            Persetujuan Akun Baru ({queue.length})
          </button>
        </div>

        {tab === 'list' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {users.map((u) => (
              <div key={u.id} className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 text-xs space-y-1">
                <p className="text-sm font-semibold text-[#F5F5F7]">{u.fullName}</p>
                <p className="text-[#A1A1A6]">@{u.username} • {u.division} • {u.role}</p>
                <p className="text-[#D4A84B]">{u.siteName || 'Belum ditempatkan'}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
            {queue.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#6B6B70]">Tidak ada pendaftaran akun menunggu persetujuan.</p>
            ) : (
              queue.map((q) => (
                <div key={q.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32] flex items-center justify-between text-xs">
                  <div>
                    <p className="font-medium text-[#F5F5F7]">{q.fullName}</p>
                    <p className="text-[#A1A1A6]">@{q.username} • {q.requestedDivision || q.division}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApprove(q.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#D4A84B] text-[#0B0B0D] font-semibold flex items-center gap-1"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Setujui
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </UnifiedShell>
  );
};

export const AdminBroadcastPage: React.FC = () => {
  const [messages, setMessages] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const load = () => {
    apiClient.get('/broadcast').then((r) => setMessages(r.data || [])).catch(() => setMessages([]));
  };
  useEffect(() => {
    load();
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/broadcast', { title, content, priority: 'NORMAL' });
    setTitle('');
    setContent('');
    load();
  };

  return (
    <UnifiedShell title="Pesan Siaran">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={handleSend} className="lg:col-span-4 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-[#F5F5F7]">Kirim Pengumuman</h2>
          <input
            required
            placeholder="Judul Pesan"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          />
          <textarea
            required
            rows={4}
            placeholder="Isi pengumuman untuk petugas..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Send className="w-4 h-4" /> Kirim Siaran
          </button>
        </form>

        <div className="lg:col-span-8 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
          {messages.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#6B6B70]">Belum ada pesan siaran.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32] text-xs">
                <p className="font-semibold text-[#F5F5F7]">{m.title}</p>
                <p className="text-[#A1A1A6] mt-1">{m.message || m.content}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </UnifiedShell>
  );
};

export const AdminSettingsPage: React.FC = () => {
  const [rule, setRule] = useState({
    workHoursPerDay: 8,
    graceMinutes: 15,
    latePenaltyPerEvent: 25000,
    mealAllowancePerDay: 25000,
    overtimeRatePerHour: 25000,
    performanceBonusEnabled: false,
    performanceBonusAmount: 300000,
  });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiClient.get('/payroll/work-rules').then((r) => r.data && setRule(r.data)).catch(() => undefined);
    apiClient.get('/audit-logs', { params: { limit: 30 } }).then((r) => setAuditLogs(r.data || [])).catch(() => undefined);
  }, []);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/payroll/work-rules', rule);
    setSavedMsg('Aturan kerja baru berhasil disimpan dan dicatat ke Audit Log.');
  };

  return (
    <UnifiedShell title="Pengaturan & Audit Log">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form onSubmit={handleSaveRule} className="lg:col-span-5 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-[#F5F5F7]">Aturan Kerja & Tarif Payroll</h2>
          {savedMsg && <p className="p-2 rounded bg-[#34C759]/10 text-[#34C759]">{savedMsg}</p>}
          <label className="block space-y-1">
            <span className="text-[#A1A1A6]">Toleransi Keterlambatan (menit)</span>
            <input
              type="number"
              value={rule.graceMinutes}
              onChange={(e) => setRule({ ...rule, graceMinutes: Number(e.target.value) })}
              className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#A1A1A6]">Denda per Kejadian Telat (Rp)</span>
            <input
              type="number"
              value={rule.latePenaltyPerEvent}
              onChange={(e) => setRule({ ...rule, latePenaltyPerEvent: Number(e.target.value) })}
              className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#A1A1A6]">Uang Makan per Hadir (Rp)</span>
            <input
              type="number"
              value={rule.mealAllowancePerDay}
              onChange={(e) => setRule({ ...rule, mealAllowancePerDay: Number(e.target.value) })}
              className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#A1A1A6]">Tarif Lembur per Jam (Rp)</span>
            <input
              type="number"
              value={rule.overtimeRatePerHour}
              onChange={(e) => setRule({ ...rule, overtimeRatePerHour: Number(e.target.value) })}
              className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
            />
          </label>
          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={rule.performanceBonusEnabled}
              onChange={(e) => setRule({ ...rule, performanceBonusEnabled: e.target.checked })}
            />
            <span>Aktifkan Insentif Kinerja</span>
          </label>
          <button type="submit" className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] font-semibold">
            Simpan Aturan Baru
          </button>
        </form>

        <div className="lg:col-span-7 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
          <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#D4A84B]" /> Riwayat Audit Log (Append-Only)
          </h2>
          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#6B6B70]">Belum ada catatan audit log.</p>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-lg bg-[#111113] border border-[#2E2E32] text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#D4A84B]">{log.action}</span>
                    <span className="text-[#6B6B70] tabular-nums">{new Date(log.createdAt).toLocaleString('id-ID')}</span>
                  </div>
                  <p className="text-[#A1A1A6] mt-0.5">
                    Oleh: {log.actorName || 'Sistem'} • Objek: {log.entity}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </UnifiedShell>
  );
};
