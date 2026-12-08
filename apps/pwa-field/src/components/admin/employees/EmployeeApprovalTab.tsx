import React, { useEffect, useState } from 'react';
import { Division, SecurityRank, UserRole, type RoleDefinition, type Site, type User } from '@patrol/types';
import { Check, Loader2, Phone, ShieldCheck, UserCheck, UserX, X } from 'lucide-react';
import { usersApi } from '../../../services/api';
import {
  DIVISION_DEFAULT_ROLE,
  DIVISION_OPTIONS,
  formatRupiah,
  parseRupiah,
  ROLE_OPTIONS,
  SECURITY_RANK_OPTIONS,
} from './employeeConstants';

interface EmployeeApprovalTabProps {
  queue: User[];
  sites: Site[];
  roles: RoleDefinition[];
  canViewPayroll: boolean;
  canApprove: boolean;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

const INPUT_CLASS =
  'w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20';

export const EmployeeApprovalTab: React.FC<EmployeeApprovalTabProps> = ({
  queue,
  sites,
  roles,
  canViewPayroll,
  canApprove,
  onRefresh,
  onToast,
}) => {
  const [approveTarget, setApproveTarget] = useState<User | null>(null);
  const [rejectTarget, setRejectTarget] = useState<User | null>(null);

  const [division, setDivision] = useState<Division>(Division.SECURITY);
  const [roleCode, setRoleCode] = useState<string>(UserRole.SECURITY_OFFICER);
  const [siteId, setSiteId] = useState<string>('');
  const [securityRank, setSecurityRank] = useState<SecurityRank>(SecurityRank.ANGGOTA);
  const [gajiPokok, setGajiPokok] = useState('4.500.000');
  const [tunjangan, setTunjangan] = useState('500.000');
  const [rejectReason, setRejectReason] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!approveTarget && !rejectTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        setApproveTarget(null);
        setRejectTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [approveTarget, rejectTarget, isSubmitting]);

  const activeSites = sites.filter((s) => s.isActive !== false);

  const openApproveModal = (candidate: User) => {
    setActionError(null);
    setApproveTarget(candidate);
    const reqDiv = ((candidate.requestedDivision || candidate.division || 'SECURITY') as string).toUpperCase();
    const validDiv = (Object.values(Division) as string[]).includes(reqDiv)
      ? (reqDiv as Division)
      : Division.SECURITY;
    setDivision(validDiv);

    const reqRole = candidate.requestedRole || DIVISION_DEFAULT_ROLE[validDiv];
    const matchedRole =
      roles.find((r) => r.code === reqRole || r.id === reqRole)?.code ||
      DIVISION_DEFAULT_ROLE[validDiv];
    setRoleCode(matchedRole);

    setSecurityRank(SecurityRank.ANGGOTA);
    setSiteId(activeSites[0]?.id || sites[0]?.id || '');
    setGajiPokok('4.500.000');
    setTunjangan('500.000');
  };

  const handleDivisionSelect = (nextDiv: Division) => {
    setDivision(nextDiv);
    setRoleCode(DIVISION_DEFAULT_ROLE[nextDiv]);
  };

  const submitApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    if (!siteId) {
      setActionError('Pilih Area penempatan terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    try {
      const roleRow = roles.find((r) => r.code === roleCode);
      await usersApi.approve(approveTarget.id, {
        roleId: roleRow?.id || roleCode,
        division,
        siteId,
        ...(division === Division.SECURITY ? { securityRank } : { securityRank: null }),
        ...(canViewPayroll
          ? {
              gajiPokok: parseRupiah(gajiPokok),
              tunjangan: parseRupiah(tunjangan),
            }
          : {}),
      });
      onToast(`Akun "${approveTarget.fullName}" berhasil disetujui dan diaktifkan.`);
      setApproveTarget(null);
      await onRefresh();
    } catch (err: any) {
      setActionError(
        err?.response?.data?.message || err?.message || 'Gagal menyetujui pendaftaran.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setActionError('Alasan penolakan wajib diisi.');
      return;
    }
    setIsSubmitting(true);
    setActionError(null);
    try {
      await usersApi.reject(rejectTarget.id, { reason: rejectReason.trim() });
      onToast(`Permohonan akun "${rejectTarget.fullName}" ditolak.`);
      setRejectTarget(null);
      setRejectReason('');
      await onRefresh();
    } catch (err: any) {
      setActionError(
        err?.response?.data?.message || err?.message || 'Gagal menolak pendaftaran.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (queue.length === 0) {
    return (
      <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-10 text-center space-y-2 animate-surface-enter">
        <ShieldCheck className="w-9 h-9 text-[#D4A84B] mx-auto opacity-80" aria-hidden="true" />
        <p className="text-sm font-semibold text-[#F5F5F7]">
          Tidak Ada Antrean Persetujuan Akun Baru
        </p>
        <p className="text-xs text-[#A1A1A6] max-w-md mx-auto">
          Semua pendaftaran personil mandiri telah ditinjau. Pendaftar baru akan muncul di sini
          untuk penentuan divisi, role, dan penempatan area.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-3 animate-surface-enter">
        {queue.map((q, idx) => (
          <div
            key={q.id}
            style={{ animationDelay: `${Math.min(idx * 40, 200)}ms` }}
            className="animate-row-enter rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-[#F5F5F7]">{q.fullName}</p>
                <span className="px-2 py-0.5 rounded-md bg-[#D4A84B]/15 border border-[#D4A84B]/35 text-[11px] font-semibold text-[#D4A84B]">
                  Menunggu Persetujuan
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A1A1A6]">
                <span className="font-mono text-[#F5F5F7]/90">@{q.username}</span>
                <span>Divisi diminta: {q.requestedDivision || q.division}</span>
                {q.phone && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="w-3 h-3" aria-hidden="true" />
                    {q.phone}
                  </span>
                )}
              </div>
            </div>

            {canApprove && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setRejectReason('');
                    setRejectTarget(q);
                  }}
                  className="min-h-[42px] px-3.5 rounded-[10px] bg-[#242428] hover:bg-[#FF3B30]/15 border border-[#2E2E32] hover:border-[#FF3B30]/40 text-xs font-semibold text-[#A1A1A6] hover:text-[#FF3B30] inline-flex items-center gap-1.5 transition-colors"
                >
                  <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tolak</span>
                </button>
                <button
                  type="button"
                  onClick={() => openApproveModal(q)}
                  className="min-h-[42px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Setujui &amp; Tempatkan</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Modal Approve */}
      {approveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[14px] max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#2E2E32] flex items-center justify-between">
              <h3 id="approve-modal-title" className="text-sm font-bold text-[#F5F5F7]">
                Setujui Akun: {approveTarget.fullName}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal persetujuan"
                onClick={() => !isSubmitting && setApproveTarget(null)}
                className="min-w-[36px] min-h-[36px] rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submitApprove} className="p-5 space-y-4 text-xs">
              {actionError && (
                <p role="alert" className="p-3 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30]">
                  {actionError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="apr-division" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                    Divisi Resmi
                  </label>
                  <select
                    id="apr-division"
                    value={division}
                    onChange={(e) => handleDivisionSelect(e.target.value as Division)}
                    className={INPUT_CLASS}
                  >
                    {DIVISION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="apr-role" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                    Role Akses
                  </label>
                  <select
                    id="apr-role"
                    value={roleCode}
                    onChange={(e) => setRoleCode(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {division === Division.SECURITY && (
                <div>
                  <label htmlFor="apr-rank" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                    Pangkat Security
                  </label>
                  <select
                    id="apr-rank"
                    value={securityRank}
                    onChange={(e) => setSecurityRank(e.target.value as SecurityRank)}
                    className={INPUT_CLASS}
                  >
                    {SECURITY_RANK_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="apr-site" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                  Penempatan Area / Site <span className="text-[#FF3B30]">*</span>
                </label>
                <select
                  id="apr-site"
                  required
                  value={siteId}
                  onChange={(e) => setSiteId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {activeSites.length === 0 && <option value="">Tidak ada area aktif</option>}
                  {activeSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {canViewPayroll && (
                <div className="grid grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label htmlFor="apr-gaji" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                      Gaji Pokok (Rp)
                    </label>
                    <input
                      id="apr-gaji"
                      type="text"
                      inputMode="numeric"
                      value={gajiPokok}
                      onChange={(e) => setGajiPokok(formatRupiah(e.target.value))}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="apr-tunjangan" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                      Tunjangan (Rp)
                    </label>
                    <input
                      id="apr-tunjangan"
                      type="text"
                      inputMode="numeric"
                      value={tunjangan}
                      onChange={(e) => setTunjangan(formatRupiah(e.target.value))}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#2E2E32]">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setApproveTarget(null)}
                  className="min-h-[42px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[42px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>Aktifkan Karyawan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reject */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[14px] max-w-md w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#2E2E32] flex items-center justify-between">
              <h3 id="reject-modal-title" className="text-sm font-bold text-[#FF3B30]">
                Tolak Pendaftaran: {rejectTarget.fullName}
              </h3>
              <button
                type="button"
                aria-label="Tutup modal penolakan"
                onClick={() => !isSubmitting && setRejectTarget(null)}
                className="min-w-[36px] min-h-[36px] rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={submitReject} className="p-5 space-y-4 text-xs">
              {actionError && (
                <p role="alert" className="p-3 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30]">
                  {actionError}
                </p>
              )}
              <div>
                <label htmlFor="rej-reason" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
                  Alasan Penolakan <span className="text-[#FF3B30]">*</span>
                </label>
                <textarea
                  id="rej-reason"
                  rows={3}
                  required
                  autoFocus
                  placeholder="Contoh: Data identitas tidak sesuai dengan daftar penempatan area."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#2E2E32]">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setRejectTarget(null)}
                  className="min-h-[42px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[42px] px-4 rounded-[10px] bg-[#FF3B30] hover:bg-[#E0352B] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>Konfirmasi Tolak</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
