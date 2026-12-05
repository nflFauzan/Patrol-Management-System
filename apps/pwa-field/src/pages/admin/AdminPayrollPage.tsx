import React, { useEffect, useState } from 'react';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { apiClient } from '../../services/api';
import { Lock, Calculator, FileText, X, Plus } from 'lucide-react';

export const AdminPayrollPage: React.FC = () => {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [useBonus, setUseBonus] = useState(true);
  const [preflight, setPreflight] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'payroll' | 'kasbon'>('payroll');
  const [slipItem, setSlipItem] = useState<any | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [loanForm, setLoanForm] = useState({ userId: '', principalAmount: '', monthlyInstallment: '', notes: '' });
  const [employees, setEmployees] = useState<any[]>([]);

  const loadPreflight = async () => {
    const res = await apiClient.get('/payroll/preflight', { params: { month, year } });
    setPreflight(res.data);
  };

  useEffect(() => {
    loadPreflight().catch(() => undefined);
    apiClient.get('/payroll/loans').then((r) => setLoans(r.data || [])).catch(() => undefined);
    apiClient.get('/users').then((r) => setEmployees(r.data || [])).catch(() => undefined);
  }, [month, year]);

  const handleCalculate = async () => {
    setStatusMsg(null);
    try {
      const res = await apiClient.post('/payroll/calculate', { month, year, usePerformanceBonus: useBonus });
      setItems(res.data?.items || []);
      await loadPreflight();
      setStatusMsg('Draft gaji berhasil dihitung dari data kehadiran nyata.');
    } catch (err: any) {
      setStatusMsg(err?.response?.data?.message || 'Gagal menghitung gaji.');
    }
  };

  const handleLock = async () => {
    if (!preflight?.periodId) return;
    try {
      await apiClient.post(`/payroll/periods/${preflight.periodId}/lock`);
      await loadPreflight();
      setStatusMsg('Periode gaji berhasil dikunci (Period Lock) dan cicilan kasbon telah dipotong.');
    } catch (err: any) {
      setStatusMsg(err?.response?.data?.message || 'Gagal mengunci periode.');
    }
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/payroll/loans', {
      userId: loanForm.userId,
      principalAmount: Number(loanForm.principalAmount),
      monthlyInstallment: Number(loanForm.monthlyInstallment),
      notes: loanForm.notes,
    });
    setLoanForm({ userId: '', principalAmount: '', monthlyInstallment: '', notes: '' });
    const res = await apiClient.get('/payroll/loans');
    setLoans(res.data || []);
  };

  const fmt = (n: number) => `Rp ${Number(n || 0).toLocaleString('id-ID')}`;

  return (
    <UnifiedShell title="Gaji & Laporan Bulanan">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('payroll')}
              className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold ${
                activeTab === 'payroll'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6]'
              }`}
            >
              Hitung Gaji & Slip
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kasbon')}
              className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold ${
                activeTab === 'kasbon'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'bg-[#1A1A1D] border border-[#2E2E32] text-[#A1A1A6]'
              }`}
            >
              Kasbon Karyawan ({loans.length})
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-[10px] bg-[#1A1A1D] border border-[#D4A84B]/50 text-xs text-[#F5F5F7]">
            {statusMsg}
          </div>
        )}

        {activeTab === 'payroll' && (
          <>
            <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        Bulan {m}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-24 bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  />
                  <label className="flex items-center gap-2 text-xs text-[#A1A1A6] ml-2">
                    <input
                      type="checkbox"
                      checked={useBonus}
                      onChange={(e) => setUseBonus(e.target.checked)}
                    />
                    Aktifkan Insentif Kinerja
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs bg-[#242428] text-[#D4A84B]">
                    Status: {preflight?.periodStatus || 'DRAFT'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCalculate}
                    disabled={preflight?.periodStatus === 'LOCKED'}
                    className="min-h-[40px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Calculator className="w-4 h-4" /> Hitung Draft
                  </button>
                  <button
                    type="button"
                    onClick={handleLock}
                    disabled={!preflight?.periodId || preflight?.periodStatus !== 'DRAFT'}
                    className="min-h-[40px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-xs font-semibold text-[#0B0B0D] flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Lock className="w-4 h-4" /> Kunci Periode
                  </button>
                </div>
              </div>

              <div className="text-xs text-[#A1A1A6] bg-[#111113] border border-[#2E2E32] rounded-lg p-3">
                Daftar Cek Periode: <strong className="text-[#FFD60A]">{preflight?.forgotClockOutCount ?? 0}</strong> Lupa Absen Pulang ·{' '}
                <strong className="text-[#FF3B30]">{preflight?.fraudFlagCount ?? 0}</strong> Scan Perlu Ditinjau ·{' '}
                <strong className="text-[#F5F5F7]">{preflight?.activeLoansCount ?? 0}</strong> Kasbon Aktif
              </div>
            </div>

            <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#111113] text-[#A1A1A6] border-b border-[#2E2E32]">
                  <tr>
                    <th className="px-4 py-3">Karyawan</th>
                    <th className="px-4 py-3 text-right">Hadir</th>
                    <th className="px-4 py-3 text-right">Telat</th>
                    <th className="px-4 py-3 text-right">Gaji + Tunj</th>
                    <th className="px-4 py-3 text-right">Potongan Telat</th>
                    <th className="px-4 py-3 text-right">Kasbon</th>
                    <th className="px-4 py-3 text-right">Diterima</th>
                    <th className="px-4 py-3 text-center">Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2E2E32]">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-[#6B6B70]">
                        Klik "Hitung Draft" untuk melihat rincian gaji bulan ini.
                      </td>
                    </tr>
                  ) : (
                    items.map((row) => (
                      <tr key={row.userId} className="hover:bg-[#242428]/50">
                        <td className="px-4 py-3 font-medium text-[#F5F5F7]">
                          {row.fullName}
                          <div className="text-[11px] text-[#A1A1A6]">{row.division}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.hadirDays}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{row.lateEvents}x</td>
                        <td className="px-4 py-3 text-right tabular-nums">{fmt(row.grossPay)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#FF3B30]">-{fmt(row.lateDeduction)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#FFD60A]">-{fmt(row.loanDeduction)}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#D4A84B]">
                          {fmt(row.netPay)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setSlipItem(row)}
                            className="px-2.5 py-1.5 rounded-md bg-[#242428] hover:bg-[#2E2E32] text-[#F5F5F7] inline-flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" /> Lihat
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {activeTab === 'kasbon' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCreateLoan}
              className="lg:col-span-4 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3"
            >
              <h3 className="text-sm font-semibold text-[#F5F5F7]">Catat Kasbon Baru</h3>
              <select
                required
                value={loanForm.userId}
                onChange={(e) => setLoanForm({ ...loanForm, userId: e.target.value })}
                className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              >
                <option value="">-- Pilih Karyawan --</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.division})
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                placeholder="Nominal Pinjaman (Rp)"
                value={loanForm.principalAmount}
                onChange={(e) => setLoanForm({ ...loanForm, principalAmount: e.target.value })}
                className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <input
                type="number"
                required
                placeholder="Cicilan per Bulan (Rp)"
                value={loanForm.monthlyInstallment}
                onChange={(e) => setLoanForm({ ...loanForm, monthlyInstallment: e.target.value })}
                className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <input
                type="text"
                placeholder="Catatan"
                value={loanForm.notes}
                onChange={(e) => setLoanForm({ ...loanForm, notes: e.target.value })}
                className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Simpan Kasbon
              </button>
            </form>

            <div className="lg:col-span-8 bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
              {loans.length === 0 ? (
                <p className="text-xs text-[#6B6B70] py-8 text-center">Belum ada catatan kasbon.</p>
              ) : (
                loans.map((l) => (
                  <div key={l.id} className="p-3 rounded-[10px] bg-[#111113] border border-[#2E2E32] flex items-center justify-between text-xs">
                    <div>
                      <p className="font-medium text-[#F5F5F7]">{l.fullName}</p>
                      <p className="text-[#A1A1A6]">
                        Cicilan: {fmt(l.monthlyInstallment)}/bln • Sisa: {fmt(l.remainingBalance)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#242428] text-[#D4A84B]">{l.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Modal Preview Slip Gaji (XSS-Safe React Modal) */}
        {slipItem && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#D4A84B]">Slip Gaji Karyawan</h3>
                  <p className="text-xs text-[#A1A1A6]">
                    Periode {month}/{year} • PT Berdikari Maju Selaras
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup Slip"
                  onClick={() => setSlipItem(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#A1A1A6]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-[#A1A1A6]">Nama</span><span className="font-medium">{slipItem.fullName}</span></div>
                <div className="flex justify-between"><span className="text-[#A1A1A6]">Hadir</span><span className="tabular-nums">{slipItem.hadirDays} hari</span></div>
                <div className="flex justify-between"><span className="text-[#A1A1A6]">Gaji Pokok (Prorata)</span><span className="tabular-nums">{fmt(slipItem.basePay)}</span></div>
                <div className="flex justify-between"><span className="text-[#A1A1A6]">Uang Makan + Tunjangan</span><span className="tabular-nums">{fmt(slipItem.mealAllowance + slipItem.fixedAllowance)}</span></div>
                <div className="flex justify-between"><span className="text-[#A1A1A6]">Lembur & Bonus</span><span className="tabular-nums">{fmt(slipItem.overtimePay + slipItem.performanceBonus)}</span></div>
                <div className="flex justify-between text-[#FF3B30]"><span>Potongan Telat + BPJS</span><span className="tabular-nums">-{fmt(slipItem.lateDeduction + slipItem.bpjsDeduction)}</span></div>
                <div className="flex justify-between text-[#FFD60A]"><span>Potongan Kasbon</span><span className="tabular-nums">-{fmt(slipItem.loanDeduction)}</span></div>
                <div className="border-t border-[#2E2E32] pt-2 flex justify-between text-sm font-semibold text-[#D4A84B]">
                  <span>Total Diterima</span>
                  <span className="tabular-nums">{fmt(slipItem.netPay)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold"
              >
                Cetak / Simpan PDF
              </button>
            </div>
          </div>
        )}
      </div>
    </UnifiedShell>
  );
};

export default AdminPayrollPage;
