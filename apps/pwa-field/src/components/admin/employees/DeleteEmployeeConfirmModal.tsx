import React, { useEffect, useState } from 'react';
import type { User } from '@patrol/types';
import { AlertTriangle, Loader2, ShieldAlert, UserX, X } from 'lucide-react';
import { usersApi } from '../../../services/api';

interface DeleteEmployeeConfirmModalProps {
  target: User | null;
  onClose: () => void;
  onDeleted: (user: User, message: string) => Promise<void> | void;
  onDeactivateInstead?: (user: User) => Promise<void> | void;
}

export const DeleteEmployeeConfirmModal: React.FC<DeleteEmployeeConfirmModalProps> = ({
  target,
  onClose,
  onDeleted,
  onDeactivateInstead,
}) => {
  const [adminPassword, setAdminPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);

  useEffect(() => {
    setAdminPassword('');
    setErrorMsg(null);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting && !isDeactivating) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, isDeleting, isDeactivating, onClose]);

  if (!target) return null;

  const handleDeactivate = async () => {
    if (!onDeactivateInstead) return;
    setIsDeactivating(true);
    setErrorMsg(null);
    try {
      await onDeactivateInstead(target);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || err?.message || 'Gagal menonaktifkan akun karyawan.',
      );
    } finally {
      setIsDeactivating(false);
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setErrorMsg('Password Admin wajib diisi untuk menghapus akun secara permanen.');
      return;
    }

    setIsDeleting(true);
    setErrorMsg(null);
    try {
      const res = await usersApi.verifyDelete({
        targetUserId: target.id,
        passwordConfirm: adminPassword,
      });
      await onDeleted(target, res.message || `Akun ${target.fullName} berhasil dihapus.`);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          'Password verifikasi salah atau akun tidak dapat dihapus.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-hapus-karyawan-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="animate-surface-enter bg-[#1A1A1D] rounded-[14px] max-w-md w-full shadow-2xl border border-[#2E2E32] overflow-hidden">
        <div className="bg-[#FF3B30]/15 border-b border-[#FF3B30]/30 text-[#FF3B30] px-5 py-3.5 flex items-center justify-between">
          <h3 id="modal-hapus-karyawan-title" className="font-semibold text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Hapus Permanen Karyawan</span>
          </h3>
          <button
            type="button"
            aria-label="Tutup modal hapus karyawan"
            onClick={() => !isDeleting && !isDeactivating && onClose()}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleConfirmDelete} className="p-5 space-y-4">
          <div className="bg-[#FF3B30]/10 border border-[#FF3B30]/25 p-3.5 rounded-[10px] text-xs space-y-1.5">
            <div className="font-semibold text-[#FF3B30] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Tindakan Permanen &amp; Audit Terbatas</span>
            </div>
            <p className="text-[#A1A1A6] leading-relaxed">
              Anda akan menghapus akun{' '}
              <strong className="text-[#F5F5F7]">{target.fullName}</strong> (@{target.username}).
              Untuk karyawan yang resign, disarankan{' '}
              <strong className="text-[#F5F5F7]">Nonaktifkan Akun</strong> agar riwayat absensi dan
              slip gaji tetap terjaga.
            </p>
          </div>

          {onDeactivateInstead && target.isActive !== false && (
            <button
              type="button"
              disabled={isDeleting || isDeactivating}
              onClick={handleDeactivate}
              className="w-full min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B]/12 hover:bg-[#D4A84B]/20 border border-[#D4A84B]/35 text-[#D4A84B] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isDeactivating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menonaktifkan...</span>
                </>
              ) : (
                <>
                  <UserX className="w-4 h-4" aria-hidden="true" />
                  <span>Nonaktifkan Akun Saja (Direkomendasikan)</span>
                </>
              )}
            </button>
          )}

          <div>
            <label htmlFor="delete-emp-admin-pw" className="block text-xs font-medium text-[#A1A1A6] mb-1.5">
              Verifikasi Password Admin untuk Hapus Permanen <span className="text-[#FF3B30]">*</span>
            </label>
            <input
              id="delete-emp-admin-pw"
              type="password"
              required
              autoFocus
              placeholder="Masukkan password akun admin Anda"
              value={adminPassword}
              onChange={(e) => {
                setAdminPassword(e.target.value);
                setErrorMsg(null);
              }}
              className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
            />
            {errorMsg && (
              <p role="alert" className="text-[11px] text-[#FF3B30] font-medium mt-1.5">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#2E2E32]">
            <button
              type="button"
              disabled={isDeleting || isDeactivating}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isDeleting || isDeactivating}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30] hover:bg-[#E0352B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Hapus Permanen</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
