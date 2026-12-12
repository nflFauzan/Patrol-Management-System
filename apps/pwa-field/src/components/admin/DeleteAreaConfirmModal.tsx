import React, { useEffect, useState } from 'react';
import type { Site } from '@patrol/types';
import { AlertTriangle, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { authApi, sitesApi } from '../../services/api';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface DeleteAreaConfirmModalProps {
  target: Site | null;
  onClose: () => void;
  onSuccess: (site: Site, permanent: boolean) => Promise<void> | void;
}

export const DeleteAreaConfirmModal: React.FC<DeleteAreaConfirmModalProps> = ({
  target,
  onClose,
  onSuccess,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isPermanentMode = target?.isActive === false;
  const dialogRef = useDialogAccessibility(Boolean(target), onClose, {
    disableEscape: isSubmitting,
  });

  useEffect(() => {
    setAdminPassword('');
    setDeleteError(null);
  }, [target]);

  if (!target) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setDeleteError('Verifikasi Password Admin wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setDeleteError(null);
    try {
      await authApi.verifyPassword(adminPassword);
      await sitesApi.remove(target.id, isPermanentMode);
      await onSuccess(target, isPermanentMode);
      onClose();
    } catch (err: any) {
      setDeleteError(
        err?.response?.data?.message ||
          err?.message ||
          (isPermanentMode
            ? 'Password tidak valid atau gagal menghapus area secara permanen.'
            : 'Password tidak valid atau gagal menonaktifkan area.'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-hapus-area-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="animate-surface-enter bg-[#1A1A1D] rounded-[12px] max-w-md w-full shadow-2xl border border-[#2E2E32] overflow-hidden focus:outline-none"
      >
        <div className="bg-[#FF3B30]/15 border-b border-[#FF3B30]/30 text-[#FF3B30] px-5 py-3.5 flex items-center justify-between">
          <h3 id="modal-hapus-area-title" className="font-semibold text-sm flex items-center gap-2">
            {isPermanentMode ? (
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isPermanentMode ? 'Hapus Permanen Area Nonaktif' : 'Konfirmasi Nonaktifkan Area'}
            </span>
          </h3>
          <button
            type="button"
            aria-label={
              isPermanentMode
                ? 'Tutup modal hapus permanen area'
                : 'Tutup modal konfirmasi nonaktifkan area'
            }
            onClick={() => !isSubmitting && onClose()}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          <div className="bg-[#FF3B30]/10 border border-[#FF3B30]/25 text-[#F5F5F7] p-3.5 rounded-[10px] text-xs space-y-1.5">
            <div className="font-semibold text-[#FF3B30] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isPermanentMode ? 'Tindakan Permanen & Tidak Dapat Dibatalkan' : 'Peringatan Keamanan Data'}
              </span>
            </div>
            <p className="text-[#A1A1A6] leading-relaxed">
              {isPermanentMode ? (
                <>
                  Anda akan menghapus permanen area nonaktif{' '}
                  <strong className="text-[#F5F5F7]">{target.name}</strong> beserta jadwal shift
                  dan pos QR-nya. Penghapusan hanya diizinkan apabila area belum memiliki riwayat
                  absensi, patroli, atau SOS.
                </>
              ) : (
                <>
                  Anda akan menonaktifkan area{' '}
                  <strong className="text-[#F5F5F7]">{target.name}</strong>. Seluruh akses absensi
                  aktif di lokasi terkait akan dihentikan hingga diaktifkan kembali dari halaman
                  Detail Area.
                </>
              )}
            </p>
          </div>

          <div>
            <label
              htmlFor="delete-admin-password"
              className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
            >
              Verifikasi Password Admin <span className="text-[#FF3B30]">*</span>
            </label>
            <input
              id="delete-admin-password"
              type="password"
              required
              data-autofocus="true"
              placeholder="Masukkan password akun admin Anda"
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                setDeleteError(null);
              }}
              className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
            />
            {deleteError && (
              <p role="alert" className="text-[11px] text-[#FF3B30] font-medium mt-1.5">
                {deleteError}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#2E2E32]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30] hover:bg-[#E0352B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>{isPermanentMode ? 'Hapus Permanen' : 'Nonaktifkan Area'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
