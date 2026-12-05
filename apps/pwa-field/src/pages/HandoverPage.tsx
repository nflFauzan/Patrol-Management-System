import React, { useEffect, useState } from 'react';
import { UnifiedShell } from '../components/layout/UnifiedShell';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api';
import { CheckCircle2, Send } from 'lucide-react';

const CHECKLIST_BY_DIVISION: Record<string, string[]> = {
  SECURITY: ['Kunci pos & gerbang lengkap', 'HT & senter berfungsi', 'Buku mutasi & tamu terisi'],
  CLEANING: ['Stok sabun & tisu tersedia', 'Peralatan pel/sapu bersih', 'Area toilet & lobi sudah dicek'],
  DRIVER: ['Kondisi armada & ban aman', 'BBM mencukupi', 'STNK & surat jalan lengkap'],
  STAFF: ['Perangkat kerja dimatikan/aman', 'Dokumen penting tersimpan', 'Tugas harian selesai'],
};

export const HandoverPage: React.FC = () => {
  const { user } = useAuth();
  const division = (user?.division || 'SECURITY').toUpperCase();
  const defaultItems = CHECKLIST_BY_DIVISION[division] || CHECKLIST_BY_DIVISION.SECURITY;

  const [shiftName, setShiftName] = useState('Pagi');
  const [checks, setChecks] = useState(defaultItems.map((label) => ({ label, ok: false })));
  const [openIssue, setOpenIssue] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [list, setList] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = () => {
    apiClient
      .get('/handovers', { params: { siteId: user?.siteId || undefined, limit: 20 } })
      .then((r) => setList(r.data || []))
      .catch(() => setList([]));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    await apiClient.post('/handovers', {
      siteId: user?.siteId || '11111111-1111-1111-1111-111111111111',
      division,
      shiftName,
      checklist: checks,
      openIssues: openIssue.trim() ? [{ title: openIssue.trim(), priority: 'MEDIUM' }] : [],
      generalNotes,
    });
    setOpenIssue('');
    setGeneralNotes('');
    setFeedback('Serah terima shift berhasil dikirim.');
    load();
  };

  const handleAccept = async (id: string) => {
    try {
      await apiClient.patch(`/handovers/${id}/accept`);
      setFeedback('Serah terima shift telah dikonfirmasi diterima.');
      load();
    } catch (err: any) {
      setFeedback(err?.response?.data?.message || 'Gagal mengonfirmasi serah terima.');
    }
  };

  return (
    <UnifiedShell title="Serah Terima Shift">
      <div className="space-y-4">
        {feedback && (
          <div className="p-3 rounded-[10px] bg-[#1A1A1D] border border-[#D4A84B]/50 text-xs text-[#F5F5F7]">
            {feedback}
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-[#F5F5F7]">Buat Catatan Serah Terima ({division})</h2>
          <select
            value={shiftName}
            onChange={(e) => setShiftName(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
          >
            <option value="Pagi">Shift Pagi</option>
            <option value="Siang">Shift Siang</option>
            <option value="Malam">Shift Malam</option>
          </select>

          <div className="space-y-2">
            {checks.map((c, idx) => (
              <label key={c.label} className="flex items-center gap-2.5 min-h-[40px] px-3 rounded-lg bg-[#111113] border border-[#2E2E32]">
                <input
                  type="checkbox"
                  checked={c.ok}
                  onChange={(e) =>
                    setChecks((prev) => prev.map((it, i) => (i === idx ? { ...it, ok: e.target.checked } : it)))
                  }
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>

          <input
            placeholder="Masalah belum selesai untuk shift berikutnya (opsional)"
            value={openIssue}
            onChange={(e) => setOpenIssue(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
          />
          <textarea
            rows={2}
            placeholder="Catatan umum shift..."
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-[#F5F5F7]"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] font-semibold flex items-center justify-center gap-1.5"
          >
            <Send className="w-4 h-4" /> Kirim Serah Terima
          </button>
        </form>

        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2 text-xs">
          <h3 className="text-sm font-semibold text-[#F5F5F7]">Riwayat Serah Terima Terbaru</h3>
          {list.length === 0 ? (
            <p className="py-6 text-center text-[#6B6B70]">Belum ada catatan serah terima.</p>
          ) : (
            list.map((h) => (
              <div key={h.id} className="p-3 rounded-lg bg-[#111113] border border-[#2E2E32] flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#F5F5F7]">Shift {h.shiftName} • {h.outgoingName}</p>
                  <p className="text-[#A1A1A6]">Status: {h.status}</p>
                </div>
                {h.status === 'PENDING_ACCEPTANCE' && h.outgoingUserId !== user?.id && (
                  <button
                    type="button"
                    onClick={() => handleAccept(h.id)}
                    className="min-h-[40px] px-3 rounded-lg bg-[#34C759] text-[#0B0B0D] font-semibold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Terima Shift
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </UnifiedShell>
  );
};

export default HandoverPage;
