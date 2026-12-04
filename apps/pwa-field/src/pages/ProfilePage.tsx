import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  KeyRound,
  CheckCircle2,
  Send,
  LogOut,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../components/ui/SkeuomorphicButton';
import { StatusBadge } from '../components/ui/StatusBadge';

function formatDivisionLabel(division?: string | null, rank?: string | null, role?: string | null): string {
  const divUpper = String(division || '').toUpperCase();
  const rankUpper = String(rank || '').toUpperCase();
  const roleUpper = String(role || '').toUpperCase();

  let divText = 'Operasional Lapangan';
  if (divUpper === 'SECURITY' || roleUpper === 'SECURITY_OFFICER') divText = 'Divisi Keamanan (Satpam)';
  else if (divUpper === 'CLEANING' || roleUpper === 'CLEANER') divText = 'Divisi Cleaning Service';
  else if (divUpper === 'DRIVER' || roleUpper === 'DRIVER') divText = 'Divisi Driver Logistik';
  else if (divUpper === 'STAFF' || roleUpper === 'STAFF') divText = 'Divisi Staff Operasional';

  let roleText = 'Petugas';
  if (roleUpper === 'ADMIN_SUPER' || roleUpper === 'SUPER_ADMIN') roleText = 'Super Administrator';
  else if (roleUpper === 'OPS_MANAGER') roleText = 'Manajer Operasional';
  else if (roleUpper === 'SITE_SUPERVISOR') roleText = 'Supervisor Area';
  else if (rankUpper === 'CHIEF') roleText = 'Chief Security';
  else if (rankUpper === 'KOMANDAN' || rankUpper === 'DANRU') roleText = 'Komandan Regu';
  else if (divUpper === 'CLEANING') roleText = 'Petugas Kebersihan';
  else if (divUpper === 'DRIVER') roleText = 'Pengemudi Armada';
  else if (divUpper === 'STAFF') roleText = 'Staff Kantor';

  return `${roleText} • ${divText}`;
}

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [username, setUsername] = useState(user?.username || '');
  const [passwordBaru, setPasswordBaru] = useState('');
  const [kfPasswordBaru, setKfPasswordBaru] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  useEffect(() => {
    if (user?.username) {
      setUsername(user.username);
    }
  }, [user]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSuccessModal(false);
        setShowLogoutModal(false);
      }
    };
    if (showSuccessModal || showLogoutModal) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [showSuccessModal, showLogoutModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!passwordBaru || passwordBaru.length < 6) {
      setFormError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (passwordBaru !== kfPasswordBaru) {
      setFormError('Kata sandi baru dan konfirmasi tidak cocok.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (user?.id) {
        await authApi.updatePassword(user.id, passwordBaru);
      }
      setShowSuccessModal(true);
    } catch (err: any) {
      setFormError('Gagal memperbarui kata sandi: ' + (err.response?.data?.message || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayName = user?.fullName || user?.username || 'Petugas Lapangan';
  const roleDivisionLabel = formatDivisionLabel(user?.division, user?.securityRank, user?.role);
  const siteLabel = user?.siteName ? `Site ${user.siteName}` : 'Belum Ada Penugasan Site';
  const isAccountActive = user?.isActive !== false;

  return (
    <div className="min-h-screen bg-[#E5E9EE] flex flex-col font-sans pb-10 text-slate-800">
      {/* Top Header App Bar */}
      <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-2.5 border-b border-slate-300/60 flex items-center justify-between">
        <button
          type="button"
          aria-label="Kembali ke Beranda"
          onClick={() => navigate('/dashboard')}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <span className="font-extrabold text-sm text-slate-800 tracking-tight">
          Profil & Pengaturan Akun
        </span>
        <div className="w-11" />
      </header>

      {/* Main Content Area */}
      <main className="px-4 pt-4 max-w-md mx-auto w-full flex-1 space-y-4">
        {/* User Card */}
        <SurfaceCard className="p-5 flex flex-col items-center text-center space-y-3">
          <div className="relative">
            <div className="w-20 h-20 rounded-full border-4 border-white shadow-soft-md overflow-hidden bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center text-white">
              <User className="w-10 h-10" />
            </div>
            <div className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center text-white shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>

          <div>
            <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
              {displayName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {roleDivisionLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <StatusBadge variant="info">{siteLabel}</StatusBadge>
            <StatusBadge variant={isAccountActive ? 'success' : 'danger'}>
              {isAccountActive ? 'Akun Aktif' : 'Akun Nonaktif'}
            </StatusBadge>
          </div>
        </SurfaceCard>

        {/* Change Password Form */}
        <SurfaceCard className="p-5 space-y-4">
          <div className="flex items-center space-x-3 pb-2 border-b border-slate-200/80">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-800 tracking-tight">
                Ubah Kata Sandi
              </h2>
              <p className="text-[11px] text-slate-500">
                Perbarui kata sandi akun Anda (minimal 6 karakter)
              </p>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-700 font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="profile-username" className="text-xs font-semibold text-slate-700">
                Username
              </label>
              <input
                id="profile-username"
                type="text"
                disabled
                value={username}
                className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-600 font-semibold cursor-not-allowed"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="profile-password-new" className="text-xs font-semibold text-slate-700">
                Kata Sandi Baru
              </label>
              <input
                id="profile-password-new"
                type="password"
                value={passwordBaru}
                onChange={(e) => {
                  setPasswordBaru(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Minimal 6 karakter"
                className="w-full bg-[#F8FAFC] border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 shadow-[inset_0_2px_4px_rgba(0,0,0,0.06)] focus:outline-none focus:bg-white focus:border-sky-500"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="profile-password-confirm" className="text-xs font-semibold text-slate-700">
                Ulangi Kata Sandi Baru
              </label>
              <input
                id="profile-password-confirm"
                type="password"
                value={kfPasswordBaru}
                onChange={(e) => {
                  setKfPasswordBaru(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Ketik ulang kata sandi baru"
                className="w-full bg-[#F8FAFC] border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 shadow-[inset_0_2px_4px_rgba(0,0,0,0.06)] focus:outline-none focus:bg-white focus:border-sky-500"
              />
            </div>

            <SkeuomorphicButton
              type="submit"
              variant="primary"
              disabled={isSubmitting || !passwordBaru}
              className="w-full min-h-[44px]"
              icon={Send}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </SkeuomorphicButton>
          </form>
        </SurfaceCard>

        {/* Logout Card */}
        <SurfaceCard className="p-4">
          <SkeuomorphicButton
            variant="danger"
            className="w-full min-h-[44px]"
            onClick={() => setShowLogoutModal(true)}
            icon={LogOut}
          >
            Keluar dari Akun
          </SkeuomorphicButton>
        </SurfaceCard>
      </main>

      {/* Password Updated Modal */}
      {showSuccessModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-3xl max-w-xs w-full p-6 text-center space-y-4 shadow-soft-xl border border-slate-200">
            <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                Kata Sandi Diperbarui
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Kata sandi akun Anda telah berhasil disimpan.
              </p>
            </div>

            <SkeuomorphicButton
              variant="primary"
              className="w-full min-h-[44px]"
              onClick={() => {
                setShowSuccessModal(false);
                setPasswordBaru('');
                setKfPasswordBaru('');
              }}
            >
              OK
            </SkeuomorphicButton>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-white rounded-3xl max-w-xs w-full p-6 text-center space-y-4 shadow-soft-xl border border-slate-200">
            <div className="w-14 h-14 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <LogOut className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                Keluar dari Akun?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Anda perlu memasukkan username dan kata sandi lagi untuk masuk kembali.
              </p>
            </div>
            <div className="flex gap-2">
              <SkeuomorphicButton
                variant="secondary"
                className="flex-1 min-h-[44px]"
                onClick={() => setShowLogoutModal(false)}
              >
                Batal
              </SkeuomorphicButton>
              <SkeuomorphicButton
                variant="danger"
                className="flex-1 min-h-[44px]"
                onClick={() => {
                  setShowLogoutModal(false);
                  logout();
                }}
              >
                Ya, Keluar
              </SkeuomorphicButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
