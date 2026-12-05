import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UnifiedShell } from '../components/layout/UnifiedShell';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api';
import { ShieldCheck, Lock, LogOut } from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!user?.id) return;
    if (newPassword.length < 6) {
      setMessage('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSaving(true);
    try {
      await apiClient.patch(`/auth/users/${user.id}/password`, { password: newPassword });
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Kata sandi berhasil diperbarui.');
    } catch (err: any) {
      setMessage(err?.response?.data?.message || 'Gagal memperbarui kata sandi.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <UnifiedShell title="Profil Saya">
      <div className="space-y-4">
        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-2">
          <p className="text-base font-semibold text-[#F5F5F7]">{user?.fullName || user?.username || '-'}</p>
          <p className="text-xs text-[#D4A84B] font-medium">
            {user?.division || '-'} • {user?.role || '-'}
          </p>
          <p className="text-xs text-[#A1A1A6]">Username: @{user?.username || '-'}</p>
          <p className="text-xs text-[#A1A1A6]">Lokasi Tugas: {user?.siteName || 'Kantor Pusat'}</p>
        </div>

        <div className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 flex items-start gap-3 text-xs">
          <ShieldCheck className="w-5 h-5 text-[#34C759] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-[#F5F5F7]">Perlindungan Data Pribadi (UU PDP)</p>
            <p className="text-[#A1A1A6]">
              Foto swafoto dan lokasi GPS hanya diambil selama Anda bertugas (Absen Masuk hingga Absen Pulang) dan dihapus otomatis setelah 180 hari.
            </p>
          </div>
        </div>

        <form onSubmit={handlePasswordSubmit} className="bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4A84B]" /> Ubah Kata Sandi
          </h2>
          {message && <p className="p-2 rounded bg-[#242428] text-[#D4A84B]">{message}</p>}
          <input
            type="password"
            placeholder="Kata sandi baru (min. 6 karakter)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2.5 text-[#F5F5F7]"
          />
          <input
            type="password"
            placeholder="Ulangi kata sandi baru"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-2.5 text-[#F5F5F7]"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] font-semibold disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
          </button>
        </form>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full min-h-[44px] rounded-[10px] bg-[#1A1A1D] border border-[#FF3B30]/40 text-[#FF3B30] text-xs font-semibold flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Keluar dari Akun
        </button>
      </div>
    </UnifiedShell>
  );
};

export default ProfilePage;
