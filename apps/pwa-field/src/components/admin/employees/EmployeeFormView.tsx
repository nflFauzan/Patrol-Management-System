import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Division, SecurityRank, UserRole, type Site, type User } from '@patrol/types';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Building2,
  Camera,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { EmployeeAvatar } from './EmployeeAvatar';
import {
  canViewPayroll,
  compressAvatarFile,
  DIVISION_DEFAULT_ROLE,
  DIVISION_OPTIONS,
  EMAIL_REGEX,
  formatRupiah,
  getDivisionMeta,
  getRoleLabel,
  getSecurityRankLabel,
  isSuperAdminRole,
  parseRupiah,
  PHONE_REGEX,
  ROLE_OPTIONS,
  SECURITY_RANK_OPTIONS,
  USERNAME_REGEX,
} from './employeeConstants';

interface EmployeeFormViewProps {
  mode: 'create' | 'edit';
  initialUser?: User | null;
  sites: Site[];
  onSubmit: (payload: Record<string, any>) => Promise<void>;
  onCancel: () => void;
}

const SECTION_CLASS =
  'rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 sm:p-6 space-y-5';
const INPUT_CLASS =
  'w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors';
const LABEL_CLASS = 'block text-xs font-medium text-[#A1A1A6] mb-1.5';

const OPERATIONAL_ROLE_SET = new Set<string>([
  UserRole.SECURITY_OFFICER,
  UserRole.CLEANER,
  UserRole.DRIVER,
  UserRole.STAFF,
]);

export const EmployeeFormView: React.FC<EmployeeFormViewProps> = ({
  mode,
  initialUser,
  sites,
  onSubmit,
  onCancel,
}) => {
  const { user: currentUser } = useAuth();
  const showPayrollSection = canViewPayroll(currentUser?.role);

  // Section 1: Akun & Identitas
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Section 2: Organisasi & Penempatan Area
  const [division, setDivision] = useState<Division>(Division.SECURITY);
  const [role, setRole] = useState<UserRole>(UserRole.SECURITY_OFFICER);
  const [securityRank, setSecurityRank] = useState<SecurityRank | null>(SecurityRank.ANGGOTA);
  const [multiSiteIds, setMultiSiteIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  // Section 3: Jam Kerja & Gaji (hanya untuk ADMIN_SUPER / HRD_PAYROLL)
  const [workingHoursPerDay, setWorkingHoursPerDay] = useState<number>(8);
  const [gajiPokok, setGajiPokok] = useState('4.500.000');
  const [tunjangan, setTunjangan] = useState('500.000');
  const [lemburPerJam, setLemburPerJam] = useState('25.000');
  const [potonganBpjs, setPotonganBpjs] = useState('150.000');
  const [potonganAlpa, setPotonganAlpa] = useState('150.000');
  const [potonganLupaAbsen, setPotonganLupaAbsen] = useState('50.000');

  // Section 4: Foto Profil
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Webcam on-demand
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Form submission
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [siteSearch, setSiteSearch] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    setSubmitError(null);
    setPhotoError(null);
    setCameraError(null);
    setAvatarChanged(false);

    if (mode === 'edit' && initialUser) {
      setFullName(initialUser.fullName || '');
      setUsername(initialUser.username || '');
      setPassword('');
      setEmail(initialUser.email || '');
      setPhone(initialUser.phone || '');

      const initDivision = (initialUser.division as Division) || Division.SECURITY;
      setDivision(initDivision);
      setRole((initialUser.role as UserRole) || DIVISION_DEFAULT_ROLE[initDivision]);
      setSecurityRank(
        initDivision === Division.SECURITY
          ? (initialUser.securityRank as SecurityRank) || SecurityRank.ANGGOTA
          : null,
      );

      const initialSites =
        Array.isArray(initialUser.multiSiteIds) && initialUser.multiSiteIds.length > 0
          ? initialUser.multiSiteIds
          : initialUser.siteId
            ? [initialUser.siteId]
            : [];
      setMultiSiteIds(initialSites);
      setIsActive(initialUser.isActive !== false);
      setAvatarPreview(initialUser.avatarUrl || null);

      setWorkingHoursPerDay(initialUser.workingHoursPerDay || 8);
      setGajiPokok(formatRupiah(initialUser.gajiPokok ?? 0));
      setTunjangan(formatRupiah(initialUser.tunjangan ?? 0));
      setLemburPerJam(formatRupiah(initialUser.lemburPerJam ?? 0));
      setPotonganBpjs(formatRupiah(initialUser.potonganBpjs ?? 0));
      setPotonganAlpa(formatRupiah(initialUser.potonganAlpa ?? 0));
      setPotonganLupaAbsen(formatRupiah(initialUser.potonganLupaAbsen ?? 0));
    } else {
      const firstActiveSite = sites.find((s) => s.isActive !== false) || sites[0];
      setFullName('');
      setUsername('');
      setPassword('');
      setEmail('');
      setPhone('');
      setDivision(Division.SECURITY);
      setRole(UserRole.SECURITY_OFFICER);
      setSecurityRank(SecurityRank.ANGGOTA);
      setMultiSiteIds(firstActiveSite ? [firstActiveSite.id] : []);
      setIsActive(true);
      setAvatarPreview(null);
      setWorkingHoursPerDay(8);
      setGajiPokok(formatRupiah(4500000));
      setTunjangan(formatRupiah(500000));
      setLemburPerJam(formatRupiah(25000));
      setPotonganBpjs(formatRupiah(150000));
      setPotonganAlpa(formatRupiah(150000));
      setPotonganLupaAbsen(formatRupiah(50000));
    }
  }, [mode, initialUser, sites]);

  const activeSites = useMemo(
    () => sites.filter((s) => s.isActive !== false || multiSiteIds.includes(s.id)),
    [sites, multiSiteIds],
  );

  const filteredSites = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    if (!q) return activeSites;
    return activeSites.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q),
    );
  }, [activeSites, siteSearch]);

  const selectedSiteObjects = useMemo(
    () =>
      multiSiteIds
        .map((id) => sites.find((s) => s.id === id))
        .filter((s): s is Site => Boolean(s)),
    [multiSiteIds, sites],
  );

  const handleDivisionChange = (nextDivision: Division) => {
    setDivision(nextDivision);
    if (OPERATIONAL_ROLE_SET.has(role) || mode === 'create') {
      setRole(DIVISION_DEFAULT_ROLE[nextDivision]);
    }
    if (nextDivision === Division.SECURITY) {
      setSecurityRank((prev) => prev || SecurityRank.ANGGOTA);
    } else {
      setSecurityRank(null);
    }
  };

  const handleToggleSite = (siteId: string) => {
    setMultiSiteIds((prev) =>
      prev.includes(siteId) ? prev.filter((id) => id !== siteId) : [...prev, siteId],
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    try {
      stopCamera();
      const compressed = await compressAvatarFile(file);
      setAvatarPreview(compressed);
      setAvatarChanged(true);
    } catch (err: any) {
      setPhotoError(err?.message || 'Gagal memproses gambar.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenCamera = async () => {
    setCameraError(null);
    setPhotoError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch (err: any) {
      setCameraError(err?.message || 'Kamera tidak tersedia atau izin ditolak.');
    }
  };

  const handleSnapCamera = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const maxDim = 400;
    const vw = video.videoWidth || 400;
    const vh = video.videoHeight || 300;
    let w = vw;
    let h = vh;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      setAvatarPreview(canvas.toDataURL('image/jpeg', 0.85));
      setAvatarChanged(true);
      stopCamera();
    }
  };

  const handleRemovePhoto = () => {
    stopCamera();
    setAvatarPreview(null);
    setAvatarChanged(true);
    setPhotoError(null);
  };

  const validateAndSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = fullName.trim();
    const trimmedUsername = username.trim().toLowerCase();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const trimmedPassword = password.trim();

    if (trimmedName.length < 3) {
      setSubmitError('Nama lengkap minimal 3 karakter.');
      return;
    }

    if (mode === 'create') {
      if (!USERNAME_REGEX.test(trimmedUsername)) {
        setSubmitError(
          'Username harus 3-32 karakter huruf kecil, angka, titik, underscore, atau strip tanpa spasi.',
        );
        return;
      }
      if (trimmedPassword.length < 8) {
        setSubmitError('Password awal minimal 8 karakter.');
        return;
      }
    } else if (trimmedPassword && trimmedPassword.length < 8) {
      setSubmitError('Password baru minimal 8 karakter jika ingin direset.');
      return;
    }

    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setSubmitError('Format alamat email tidak valid.');
      return;
    }

    if (trimmedPhone && !PHONE_REGEX.test(trimmedPhone)) {
      setSubmitError('Nomor WhatsApp/HP harus 8-20 digit angka yang valid.');
      return;
    }

    if (!isSuperAdminRole(role) && multiSiteIds.length === 0) {
      setSubmitError('Pilih minimal 1 Area penempatan untuk peran non-Super Admin.');
      return;
    }

    const parsedHours = Math.trunc(Number(workingHoursPerDay));
    if (showPayrollSection && (Number.isNaN(parsedHours) || parsedHours < 1 || parsedHours > 24)) {
      setSubmitError('Jam kerja per hari harus di antara 1 sampai 24 jam.');
      return;
    }

    const payload: Record<string, any> = {
      ...(mode === 'create' ? { username: trimmedUsername } : {}),
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
      fullName: trimmedName,
      email: trimmedEmail || undefined,
      phone: trimmedPhone || undefined,
      role,
      division,
      securityRank: division === Division.SECURITY ? securityRank || SecurityRank.ANGGOTA : null,
      siteId: multiSiteIds[0] || null,
      multiSiteIds,
      isActive,
      ...(avatarChanged ? { avatarUrl: avatarPreview || null } : {}),
      ...(showPayrollSection
        ? {
            workingHoursPerDay: parsedHours,
            gajiPokok: parseRupiah(gajiPokok),
            tunjangan: parseRupiah(tunjangan),
            lemburPerJam: parseRupiah(lemburPerJam),
            potonganBpjs: parseRupiah(potonganBpjs),
            potonganAlpa: parseRupiah(potonganAlpa),
            potonganLupaAbsen: parseRupiah(potonganLupaAbsen),
          }
        : {}),
    };

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err: any) {
      const apiMsg = err?.response?.data?.message;
      setSubmitError(
        Array.isArray(apiMsg)
          ? apiMsg.join('. ')
          : apiMsg || err?.message || 'Gagal menyimpan data karyawan.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const divisionMeta = getDivisionMeta(division);
  const previewReadyCount = [
    fullName.trim().length >= 3,
    mode === 'edit' ? true : USERNAME_REGEX.test(username.trim().toLowerCase()),
    mode === 'edit' ? password.trim().length === 0 || password.trim().length >= 8 : password.trim().length >= 8,
    isSuperAdminRole(role) || multiSiteIds.length > 0,
  ].filter(Boolean).length;

  return (
    <form onSubmit={validateAndSubmit} className="max-w-7xl mx-auto pb-28 sm:pb-12 space-y-5 animate-surface-enter">
      {/* Top Back & Title Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] min-w-[44px] px-3 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] inline-flex items-center gap-2 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Kembali</span>
          </button>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#F5F5F7] tracking-tight">
              {mode === 'create'
                ? 'Tambah Karyawan Baru'
                : `Edit Profil: ${initialUser?.fullName || ''}`}
            </h2>
            <p className="text-xs text-[#A1A1A6] mt-0.5">
              {mode === 'create'
                ? 'Daftarkan akun, divisi, penempatan multi-area, dan konfigurasi operasional karyawan.'
                : 'Perbarui informasi personil, pemindahan area tugas, atau reset kata sandi.'}
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{mode === 'create' ? 'Simpan Karyawan Baru' : 'Simpan Perubahan'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#FF3B30]/40 bg-[#FF3B30]/10 px-4 py-3.5 text-xs text-[#F5F5F7] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-[#FF3B30] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#FF3B30]">Periksa Isian Formulir</p>
            <p className="text-[#F5F5F7]/90 mt-0.5">{submitError}</p>
          </div>
        </div>
      )}

      {/* Asymmetric 12-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Form Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Section 1: Akun & Identitas */}
          <section className={SECTION_CLASS} aria-labelledby="sec-identitas-title">
            <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[9px] bg-[#D4A84B]/12 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B]">
                  <UserIcon className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="sec-identitas-title" className="text-sm font-semibold text-[#F5F5F7]">
                    1. Akun &amp; Identitas Karyawan
                  </h2>
                  <p className="text-[11px] text-[#A1A1A6]">
                    Kredensial login dan informasi kontak personil
                  </p>
                </div>
              </div>
              {mode === 'edit' && (
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="sr-only peer"
                  />
                  <span className="text-xs font-medium text-[#A1A1A6]">Status:</span>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                      isActive
                        ? 'bg-[#34C759]/15 text-[#34C759] border-[#34C759]/30'
                        : 'bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30'
                    }`}
                  >
                    {isActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="emp-fullname" className={LABEL_CLASS}>
                  Nama Lengkap <span className="text-[#FF3B30]">*</span>
                </label>
                <input
                  id="emp-fullname"
                  type="text"
                  required
                  minLength={3}
                  maxLength={150}
                  placeholder="Contoh: Ahmad Fauzi Ramadhan"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="emp-username" className={LABEL_CLASS}>
                  Username Login <span className="text-[#FF3B30]">*</span>
                </label>
                <div className="relative">
                  <input
                    id="emp-username"
                    type="text"
                    required={mode === 'create'}
                    readOnly={mode === 'edit'}
                    disabled={mode === 'edit'}
                    placeholder="contoh: ahmad.fauzi"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                    }
                    className={`${INPUT_CLASS} font-mono ${
                      mode === 'edit' ? 'opacity-70 pr-10 bg-[#0B0B0D]' : ''
                    }`}
                  />
                  {mode === 'edit' && (
                    <Lock
                      className="w-4 h-4 text-[#6B6B70] absolute right-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="text-[11px] text-[#6B6B70] mt-1">
                  {mode === 'edit'
                    ? 'Username terkunci untuk menjaga integritas log absensi & audit.'
                    : '3-32 karakter huruf kecil, angka, titik (.), underscore (_), atau strip (-).'}
                </p>
              </div>

              <div>
                <label htmlFor="emp-password" className={LABEL_CLASS}>
                  {mode === 'create' ? (
                    <>
                      Password Awal <span className="text-[#FF3B30]">*</span>
                    </>
                  ) : (
                    'Reset Password (Opsional)'
                  )}
                </label>
                <div className="relative">
                  <input
                    id="emp-password"
                    type={showPassword ? 'text' : 'password'}
                    required={mode === 'create'}
                    minLength={mode === 'create' ? 8 : undefined}
                    placeholder={
                      mode === 'create'
                        ? 'Minimal 8 karakter'
                        : 'Kosongkan jika tidak ingin mengganti'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${INPUT_CLASS} pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#A1A1A6] hover:text-[#D4A84B] absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="emp-email" className={LABEL_CLASS}>
                  Email Korporat / Pribadi (Opsional)
                </label>
                <input
                  id="emp-email"
                  type="email"
                  placeholder="nama@perusahaan.co.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="emp-phone" className={LABEL_CLASS}>
                  No. WhatsApp / HP (Opsional)
                </label>
                <input
                  id="emp-phone"
                  type="tel"
                  placeholder="081234567890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>
          </section>

          {/* Section 2: Divisi, Role & Penempatan Multi-Area */}
          <section className={SECTION_CLASS} aria-labelledby="sec-org-title">
            <div className="flex items-center gap-2.5 border-b border-[#2E2E32] pb-3">
              <div className="w-8 h-8 rounded-[9px] bg-[#D4A84B]/12 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B]">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="sec-org-title" className="text-sm font-semibold text-[#F5F5F7]">
                  2. Divisi, Jabatan &amp; Penempatan Area
                </h2>
                <p className="text-[11px] text-[#A1A1A6]">
                  Role akses dan penugasan multi-site (area pertama menjadi lokasi utama)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="emp-division" className={LABEL_CLASS}>
                  Divisi Operasional <span className="text-[#FF3B30]">*</span>
                </label>
                <select
                  id="emp-division"
                  value={division}
                  onChange={(e) => handleDivisionChange(e.target.value as Division)}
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
                <label htmlFor="emp-role" className={LABEL_CLASS}>
                  Role Akses Sistem <span className="text-[#FF3B30]">*</span>
                </label>
                <select
                  id="emp-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className={INPUT_CLASS}
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#6B6B70] mt-1">
                  {ROLE_OPTIONS.find((r) => r.value === role)?.description ||
                    'Hak akses terikat RBAC sistem.'}
                </p>
              </div>

              {division === Division.SECURITY && (
                <div className="sm:col-span-2 animate-row-enter">
                  <label htmlFor="emp-rank" className={LABEL_CLASS}>
                    Pangkat Security <span className="text-[#FF3B30]">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {SECURITY_RANK_OPTIONS.map((opt) => {
                      const active = securityRank === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSecurityRank(opt.value)}
                          className={`min-h-[44px] px-3 py-2 rounded-[10px] border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#D4A84B]/15 border-[#D4A84B] text-[#D4A84B]'
                              : 'bg-[#111113] border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Multi-Select Area Penempatan */}
              <div className="sm:col-span-2 space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="emp-site-search" className="text-xs font-medium text-[#A1A1A6]">
                    Penempatan Area / Site ({multiSiteIds.length} dipilih){' '}
                    {!isSuperAdminRole(role) && <span className="text-[#FF3B30]">*</span>}
                  </label>
                  <input
                    id="emp-site-search"
                    type="text"
                    placeholder="Filter nama area..."
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                    className="w-full sm:w-52 min-h-[36px] bg-[#111113] border border-[#2E2E32] rounded-lg px-3 py-1.5 text-xs text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B]"
                  />
                </div>

                {activeSites.length === 0 ? (
                  <div className="rounded-[10px] border border-[#2E2E32] bg-[#111113] p-4 text-xs text-[#A1A1A6]">
                    Belum ada Area/Site aktif yang tersedia. Tambahkan Area di menu Lokasi terlebih
                    dahulu.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {filteredSites.map((site) => {
                      const idx = multiSiteIds.indexOf(site.id);
                      const checked = idx !== -1;
                      const isPrimary = idx === 0;
                      return (
                        <button
                          key={site.id}
                          type="button"
                          data-site-id={site.id}
                          aria-pressed={checked}
                          onClick={() => handleToggleSite(site.id)}
                          className={`min-h-[48px] text-left px-3.5 py-2.5 rounded-[10px] border flex items-center justify-between gap-2 transition-colors ${
                            checked
                              ? 'bg-[#D4A84B]/12 border-[#D4A84B] text-[#F5F5F7]'
                              : 'bg-[#111113] border-[#2E2E32] text-[#A1A1A6] hover:bg-[#242428] hover:text-[#F5F5F7]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{site.name}</p>
                            <p className="text-[11px] text-[#6B6B70] truncate">
                              {site.city || site.address || site.code || 'Lokasi operasional'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isPrimary && (
                              <span className="px-1.5 py-0.5 rounded bg-[#D4A84B] text-[#0B0B0D] text-[10px] font-bold">
                                Utama
                              </span>
                            )}
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                                checked
                                  ? 'bg-[#D4A84B] border-[#D4A84B] text-[#0B0B0D]'
                                  : 'border-[#3A3A3E] bg-[#1A1A1D]'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Section 3: Jam Kerja & Komponen Gaji (ONLY ADMIN_SUPER & HRD_PAYROLL) */}
          {showPayrollSection && (
            <section className={SECTION_CLASS} aria-labelledby="sec-gaji-title">
              <div className="flex items-center justify-between gap-2 border-b border-[#2E2E32] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[9px] bg-[#34C759]/12 border border-[#34C759]/30 flex items-center justify-center text-[#34C759]">
                    <Banknote className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="sec-gaji-title" className="text-sm font-semibold text-[#F5F5F7]">
                      3. Jam Kerja &amp; Komponen Gaji
                    </h2>
                    <p className="text-[11px] text-[#A1A1A6]">
                      Akses terbatas khusus Super Admin dan HRD Payroll
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="emp-hours" className={LABEL_CLASS}>
                    Jam Kerja / Hari (1-24)
                  </label>
                  <input
                    id="emp-hours"
                    type="number"
                    min={1}
                    max={24}
                    step={1}
                    value={workingHoursPerDay}
                    onChange={(e) => setWorkingHoursPerDay(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>

                {[
                  { id: 'emp-gaji-pokok', label: 'Gaji Pokok (Rp)', val: gajiPokok, set: setGajiPokok },
                  { id: 'emp-tunjangan', label: 'Tunjangan Tetap (Rp)', val: tunjangan, set: setTunjangan },
                  { id: 'emp-lembur', label: 'Rate Lembur / Jam (Rp)', val: lemburPerJam, set: setLemburPerJam },
                  { id: 'emp-bpjs', label: 'Potongan BPJS (Rp)', val: potonganBpjs, set: setPotonganBpjs },
                  { id: 'emp-alpa', label: 'Potongan Alpa / Hari (Rp)', val: potonganAlpa, set: setPotonganAlpa },
                  {
                    id: 'emp-lupa',
                    label: 'Potongan Lupa Absen (Rp)',
                    val: potonganLupaAbsen,
                    set: setPotonganLupaAbsen,
                  },
                ].map((f) => (
                  <div key={f.id}>
                    <label htmlFor={f.id} className={LABEL_CLASS}>
                      {f.label}
                    </label>
                    <div className="relative">
                      <span className="text-xs font-semibold text-[#6B6B70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        Rp
                      </span>
                      <input
                        id={f.id}
                        type="text"
                        inputMode="numeric"
                        value={f.val}
                        onChange={(e) => f.set(formatRupiah(e.target.value))}
                        className={`${INPUT_CLASS} pl-10 tabular-nums`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Rail: Live Preview Card & Photo Manager */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
          {/* Live Identity Card Preview */}
          <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] overflow-hidden">
            <div className="h-1.5 bg-[#D4A84B]" />
            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <EmployeeAvatar
                  avatarUrl={avatarPreview}
                  fullName={fullName || 'Karyawan Baru'}
                  division={division}
                  size="xl"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#F5F5F7] truncate">
                    {fullName.trim() || 'Nama Lengkap Karyawan'}
                  </p>
                  <p className="text-xs font-mono text-[#A1A1A6] truncate">
                    @{username.trim() || 'username'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${divisionMeta.badgeClass}`}
                    >
                      {divisionMeta.label}
                    </span>
                    {division === Division.SECURITY && securityRank && (
                      <span className="px-2 py-0.5 rounded-md border border-[#2E2E32] bg-[#111113] text-[11px] font-medium text-[#D4A84B]">
                        {getSecurityRankLabel(securityRank)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Photo Upload + Webcam Box */}
              <div className="rounded-[12px] border border-[#2E2E32] bg-[#111113] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F5F5F7]">
                    Foto Profil (Maks 400x400px)
                  </span>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="text-[11px] font-semibold text-[#FF3B30] hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      Hapus
                    </button>
                  )}
                </div>

                {isCameraOpen && (
                  <div className="space-y-2">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full aspect-square max-h-56 object-cover rounded-[10px] border border-[#2E2E32]"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleSnapCamera}
                        className="min-h-[40px] rounded-[9px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-bold"
                      >
                        Ambil Foto
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="min-h-[40px] rounded-[9px] bg-[#242428] text-[#F5F5F7] text-xs font-semibold"
                      >
                        Tutup Kamera
                      </button>
                    </div>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] px-3 rounded-[9px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                    <span>Unggah File</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenCamera}
                    className="min-h-[42px] px-3 rounded-[9px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                    <span>Kamera</span>
                  </button>
                </div>

                {(photoError || cameraError) && (
                  <p role="alert" className="text-[11px] text-[#FF3B30] font-medium">
                    {photoError || cameraError}
                  </p>
                )}
              </div>

              {/* Ringkasan Penempatan & Kesiapan */}
              <div className="space-y-2.5 pt-1 text-xs">
                <div className="flex items-center justify-between text-[#A1A1A6]">
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                    Role Sistem
                  </span>
                  <span className="font-semibold text-[#F5F5F7]">{getRoleLabel(role)}</span>
                </div>
                <div className="flex items-start justify-between gap-2 text-[#A1A1A6]">
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                    Area Tugas
                  </span>
                  <span className="font-semibold text-[#F5F5F7] text-right">
                    {selectedSiteObjects.length > 0
                      ? selectedSiteObjects.map((s) => s.name).join(', ')
                      : isSuperAdminRole(role)
                        ? 'Semua Area (Global)'
                        : 'Belum dipilih'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#2E2E32] flex items-center justify-between">
                  <span className="text-[11px] text-[#A1A1A6]">Kelengkapan Wajib</span>
                  <span className="text-[11px] font-semibold tabular-nums text-[#D4A84B]">
                    {previewReadyCount}/4 Terpenuhi
                  </span>
                </div>
              </div>
            </div>
          </div>

          {mode === 'edit' && (
            <button
              type="button"
              onClick={() => {
                setPassword('');
                setSubmitError(null);
              }}
              className="w-full min-h-[42px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-medium text-[#A1A1A6] hover:text-[#F5F5F7] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bersihkan Input Reset Password</span>
            </button>
          )}
        </aside>
      </div>

      {/* Sticky Bottom Action Bar (Mobile & Tablet) */}
      <div className="sm:hidden fixed bottom-[64px] inset-x-0 z-30 bg-[#111113]/95 backdrop-blur-md border-t border-[#2E2E32] px-4 py-3 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="flex-1 min-h-[44px] rounded-[10px] bg-[#1A1A1D] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex-[2] min-h-[44px] rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>{mode === 'create' ? 'Simpan Karyawan' : 'Simpan Perubahan'}</span>
          )}
        </button>
      </div>
    </form>
  );
};
