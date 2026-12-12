import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, HelpCircle, Lock, Shield, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [hpInput, setHpInput] = useState(''); // Honeypot
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeInfoModal, setActiveInfoModal] = useState<'register' | 'forgot' | null>(null);

  useEffect(() => {
    if (!activeInfoModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveInfoModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeInfoModal]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!username.trim() || !password) {
      setErrorMessage('Username dan kata sandi wajib diisi.');
      return;
    }
    setIsLoading(true);

    try {
      if (hpInput.trim() !== '') {
        throw new Error('Validasi keamanan gagal.');
      }

      await login({
        username: username.trim(),
        password,
        hp_input: hpInput,
      });

      const fromState = (location.state as any)?.from;
      const redirectTo = fromState?.pathname
        ? `${fromState.pathname}${fromState.search || ''}`
        : '/dashboard';
navigate(redirectTo, { replace: true });
    } catch (err: any) {
  setErrorMessage(
    err.response?.data?.message ||
    err.message ||
    'Username atau kata sandi salah. Silakan periksa kembali.',
  );
} finally {
  setIsLoading(false);
}
  };

return (
        <div className="min-h-screen bg-[#E5E9EE] flex flex-col justify-between items-center p-4 sm:p-6 font-sans text-slate-800">
          <div className="w-full max-w-sm my-auto bg-white rounded-3xl shadow-soft-xl p-6 sm:p-7 border border-slate-200/90">
            {/* Brand Identity */}
            <div className="mb-6 text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 text-white flex items-center justify-center shadow-md">
                <Shield className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Portal Operasional &amp; Command Center
                </h1>
                <p className="text-xs font-medium text-slate-500 mt-0.5">
                  PT Berdikari Maju Selaras
                </p>
              </div>
            </div>

            {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold text-left"
                >
                  {errorMessage}
                </div>
        )}

                <form onSubmit={handleLogin} className="space-y-4 text-left">
                  {/* Honeypot field hidden from screen readers and layout */}
                  <input
                    type="text"
                    name="hp_input"
                    value={hpInput}
                    onChange={(e) => setHpInput(e.target.value)}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                  />

                  <div>
                    <label htmlFor="pwa-login-username" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Username atau NIK
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pwa-login-username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        required
                        autoComplete="username"
                        className="w-full min-h-[44px] pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                        placeholder="Ketik username Anda"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pwa-login-password" className="block text-xs font-bold text-slate-700 mb-1.5">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="pwa-login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className="w-full min-h-[44px] pl-10 pr-12 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                        placeholder="Ketik kata sandi"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        onClick={() => setShowPassword(!showPassword)}
                        className="w-11 h-11 flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[46px] py-2.5 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-bold rounded-xl shadow-md transition disabled:opacity-50 text-sm"
                  >
                    {isLoading ? 'Memverifikasi...' : 'Masuk'}
                  </button>

                  <div className="pt-1 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveInfoModal('forgot')}
                      className="min-h-[40px] px-1 text-sky-700 hover:text-sky-900 font-semibold inline-flex items-center gap-1"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Lupa Sandi?</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveInfoModal('register')}
                      className="min-h-[40px] px-1 text-slate-600 hover:text-slate-900 font-semibold"
                    >
                      Belum Punya Akun?
                    </button>
                  </div>
                </form>
              </div>

            <footer className="w-full max-w-sm text-center py-3 text-[11px] font-medium text-slate-500">
              © 2026 PT Berdikari Maju Selaras • Sistem Patroli &amp; Fasilitas
            </footer>

                    {/* Info Modal (Register / Forgot Password) */}
                    {activeInfoModal && (
                      <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
                      >
                        <div className="bg-white rounded-3xl max-w-xs w-full p-5 space-y-4 shadow-soft-xl border border-slate-200 text-left">
                          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                            <h2 className="text-sm font-extrabold text-slate-900">
                              {activeInfoModal === 'register'
                                ? 'Pendaftaran Akun Personil'
                                : 'Pemulihan Kata Sandi'}
                            </h2>
                            <button
                              type="button"
                              aria-label="Tutup informasi"
                              onClick={() => setActiveInfoModal(null)}
                              className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 -mr-2"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                            <div className="text-xs text-slate-600 leading-relaxed space-y-2">
                              {activeInfoModal === 'register' ? (
                                <>
                                  <p>
                                    Akun petugas lapangan dibuat dan disetujui secara terpusat oleh Admin / HRD perusahaan.
                                  </p>
                                  <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-medium">
                                    Silakan hubungi Komandan Regu atau Supervisor Site Anda untuk mendapatkan username dan kata sandi awal.
                                  </div>
                                </>
                              ) : (
                                <>
                                  <p>
                                    Jika Anda lupa username atau kata sandi, reset akun harus dilakukan oleh supervisor agar keamanan data terjaga.
                                  </p>
                                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                                    Hubungi Administrator Site / Komandan Regu Anda untuk mereset kata sandi sementara.
                                  </div>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveInfoModal(null)}
                              className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                            >
                              Saya Mengerti
                            </button>
                          </div>
                        </div>
      )}
                      </div>
                    );
};
