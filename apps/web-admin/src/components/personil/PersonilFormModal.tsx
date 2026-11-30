'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Pencil,
  Camera,
  RotateCcw,
  Upload,
  Trash2,
  X,
  Info,
  CheckCircle2,
  AlertCircle,
  Banknote,
} from 'lucide-react';
import { UserItem } from '../../lib/DataContext';
import { AreaSiteData } from '../AreaManagementView';
import { PersonilAvatar } from './PersonilAvatar';
import { SkeuomorphicButton } from '../ui/SkeuomorphicButton';
import { InsetInput } from '../ui/InsetInput';

interface PersonilFormModalProps {
  mode: 'create' | 'edit';
  isOpen: boolean;
  initialUser?: UserItem | null;
  sites: AreaSiteData[];
  existingUsersCount: number;
  onClose: () => void;
  onSubmit: (userData: UserItem) => Promise<void>;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB raw limit before compression

const formatRupiah = (val: number | string | undefined): string => {
  if (val === undefined || val === null || val === '') return '0';
  const clean = String(val).replace(/\D/g, '');
  if (!clean) return '0';
  return new Intl.NumberFormat('id-ID').format(Number(clean));
};

const parseRupiah = (val: string): number => {
  return Number(val.replace(/\D/g, '')) || 0;
};

/**
 * Compresses & resizes an image file to max 400x400px JPEG Data URI (~25-60KB)
 * so it persists reliably inline in PostgreSQL TEXT (Render-safe).
 */
async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const maxDim = 400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser ini.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function mapPositionFromUser(user: UserItem): string {
  if (user.role === 'ADMIN_AREA') return 'Admin Area';
  if (user.division === 'CLEANING') return 'Cleaning Service';
  if (user.division === 'DRIVER') return 'Driver';
  if (user.division === 'STAFF') return 'Staf';
  return 'Security';
}

function mapPositionToRoleDivision(posisi: string): { division: string; role: string } {
  switch (posisi) {
    case 'Cleaning Service':
      return { division: 'CLEANING', role: 'CLEANER' };
    case 'Driver':
      return { division: 'DRIVER', role: 'DRIVER' };
    case 'Staf':
      return { division: 'STAFF', role: 'STAFF' };
    case 'Admin Area':
      return { division: 'SECURITY', role: 'ADMIN_AREA' };
    default:
      return { division: 'SECURITY', role: 'SECURITY_OFFICER' };
  }
}

export const PersonilFormModal: React.FC<PersonilFormModalProps> = ({
  mode,
  isOpen,
  initialUser,
  sites,
  existingUsersCount,
  onClose,
  onSubmit,
}) => {
  // Core fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [posisi, setPosisi] = useState('Security');
  const [jabatan, setJabatan] = useState('ANGGOTA');
  const [siteId, setSiteId] = useState('');
  const [workingHours, setWorkingHours] = useState<number>(8);
  const [isActive, setIsActive] = useState(true);

  // Financial fields (all 6 consistent across Create & Edit)
  const [gajiPokok, setGajiPokok] = useState('4.800.000');
  const [tunjangan, setTunjangan] = useState('600.000');
  const [lemburPerJam, setLemburPerJam] = useState('25.000');
  const [potonganBpjs, setPotonganBpjs] = useState('150.000');
  const [potonganAlpa, setPotonganAlpa] = useState('150.000');
  const [potonganLupaAbsen, setPotonganLupaAbsen] = useState('50.000');

  // Photo state (File upload + Webcam)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Webcam state (on-demand)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Submit state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  };

  // Initialize form when modal opens or mode/initialUser changes
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    setSubmitError(null);
    setPhotoError(null);
    setCameraError(null);
    setPhotoChanged(false);

    if (mode === 'edit' && initialUser) {
      setFullName(initialUser.fullName || '');
      setUsername(initialUser.username || '');
      setPassword('');
      setPhone(initialUser.phone || '');
      const mappedPosisi = mapPositionFromUser(initialUser);
      setPosisi(mappedPosisi);
      const rank = (initialUser.securityRank || 'ANGGOTA').toUpperCase();
      setJabatan(rank.includes('CHIEF') ? 'CHIEF' : rank.includes('KOMANDAN') ? 'KOMANDAN' : 'ANGGOTA');

      const matchedSite =
        sites.find((s) => s.id === initialUser.siteId) ||
        sites.find((s) => s.name === initialUser.siteName) ||
        sites[0];
      setSiteId(matchedSite?.id || initialUser.siteId || '');
      setWorkingHours(initialUser.workingHoursPerDay || 8);
      setIsActive(initialUser.isActive !== false);
      setPhotoPreview(initialUser.photoUrl || null);

      setGajiPokok(formatRupiah(initialUser.gajiPokok ?? 0));
      setTunjangan(formatRupiah(initialUser.tunjangan ?? 0));
      setLemburPerJam(formatRupiah(initialUser.lemburPerJam ?? 0));
      setPotonganBpjs(formatRupiah(initialUser.potonganBpjs ?? 0));
      setPotonganAlpa(formatRupiah(initialUser.potonganTidakMasuk ?? initialUser.potonganAlpa ?? 0));
      setPotonganLupaAbsen(
        formatRupiah(initialUser.potonganLupaAbsensi ?? initialUser.potonganLupaAbsen ?? 0),
      );
    } else {
      setFullName('');
      setUsername('');
      setPassword('');
      setPhone('');
      setPosisi('Security');
      setJabatan('ANGGOTA');
      setSiteId(sites[0]?.id || '');
      setWorkingHours(8);
      setIsActive(true);
      setPhotoPreview(null);

      setGajiPokok(formatRupiah(4800000));
      setTunjangan(formatRupiah(600000));
      setLemburPerJam(formatRupiah(25000));
      setPotonganBpjs(formatRupiah(150000));
      setPotonganAlpa(formatRupiah(150000));
      setPotonganLupaAbsen(formatRupiah(50000));
    }
  }, [isOpen, mode, initialUser, sites]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setPhotoError('Format file harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPhotoError('Ukuran file maksimal 5 MB.');
      return;
    }

    try {
      stopCamera();
      const compressedDataUri = await compressImageFile(file);
      setPhotoPreview(compressedDataUri);
      setPhotoChanged(true);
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
      }, 50);
    } catch (err: any) {
      setCameraError(err?.message || 'Kamera tidak tersedia atau izin ditolak.');
    }
  };

  const handleSnapCamera = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const w = Math.min(video.videoWidth || 400, 400);
    const h = Math.round(((video.videoHeight || 300) * w) / (video.videoWidth || 400));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      setPhotoPreview(canvas.toDataURL('image/jpeg', 0.85));
      setPhotoChanged(true);
      stopCamera();
    }
  };

  const handleRemovePhoto = () => {
    stopCamera();
    setPhotoPreview(null);
    setPhotoChanged(true);
    setPhotoError(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!fullName.trim()) {
      setSubmitError('Nama lengkap wajib diisi.');
      return;
    }
    if (mode === 'create' && (!username.trim() || !password.trim())) {
      setSubmitError('Username dan password login wajib diisi.');
      return;
    }
    if (!posisi) {
      setSubmitError('Divisi / Posisi wajib dipilih.');
      return;
    }

    const selectedSite = sites.find((s) => s.id === siteId) || sites[0];
    const { division, role } = mapPositionToRoleDivision(posisi);
    const computedRank = posisi === 'Security' ? jabatan : 'ANGGOTA';

    const payload: UserItem = {
      id: mode === 'edit' && initialUser ? initialUser.id : `user-${Date.now()}`,
      nik:
        mode === 'edit' && initialUser
          ? initialUser.nik
          : `P-${String(existingUsersCount + 1).padStart(3, '0')}`,
      fullName: fullName.trim(),
      username: username.trim().toLowerCase(),
      ...(password.trim() ? { password: password.trim() } : {}),
      phone: phone.trim(),
      role,
      division,
      securityRank: computedRank,
      siteId: selectedSite?.id || undefined,
      siteName: selectedSite?.name || '-',
      workingHoursPerDay: Math.min(24, Math.max(1, Number(workingHours) || 8)),
      isActive,
      photoUrl: photoChanged
        ? photoPreview || ''
        : mode === 'edit'
          ? initialUser?.photoUrl
          : photoPreview || undefined,
      gajiPokok: parseRupiah(gajiPokok),
      tunjangan: parseRupiah(tunjangan),
      lemburPerJam: parseRupiah(lemburPerJam),
      potonganBpjs: parseRupiah(potonganBpjs),
      potonganTidakMasuk: parseRupiah(potonganAlpa),
      potonganAlpa: parseRupiah(potonganAlpa),
      potonganLupaAbsensi: parseRupiah(potonganLupaAbsen),
      potonganLupaAbsen: parseRupiah(potonganLupaAbsen),
    };

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err: any) {
      setSubmitError(err?.message || 'Terjadi kesalahan saat menyimpan data personel.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <h5 className="font-extrabold text-base flex items-center space-x-2">
            {mode === 'create' ? (
              <Users className="w-5 h-5 text-sky-400" />
            ) : (
              <Pencil className="w-4 h-4 text-sky-400" />
            )}
            <span>
              {mode === 'create'
                ? 'Form Tambah Personel Baru'
                : `Edit Data Personel: ${initialUser?.fullName}`}
            </span>
          </h5>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded-lg transition"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-6 overflow-y-auto space-y-5 text-xs">
          {submitError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex items-center space-x-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Kolom Kiri: Upload Foto & Webcam */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">Foto Profil Personel</label>

              <div className="relative w-full aspect-square max-h-56 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
                {isCameraOpen ? (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                  </>
                ) : photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Preview Foto Personel"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 space-y-2 p-4 text-center">
                    <PersonilAvatar
                      fullName={fullName || 'Personel'}
                      division={mapPositionToRoleDivision(posisi).division}
                      size="xl"
                    />
                    <span className="text-[11px] font-medium">
                      Belum ada foto. Unggah gambar atau ambil via kamera.
                    </span>
                  </div>
                )}
              </div>

              {photoPreview && !isCameraOpen && (
                <div className="flex items-center space-x-1.5 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{photoChanged ? 'Foto baru siap disimpan' : 'Foto tersimpan'}</span>
                </div>
              )}

              {(photoError || cameraError) && (
                <p className="text-[11px] text-rose-600 font-semibold">
                  {photoError || cameraError}
                </p>
              )}

              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
                data-testid="personil-photo-input"
              />

              <div className="space-y-2">
                {isCameraOpen ? (
                  <div className="grid grid-cols-2 gap-2">
                    <SkeuomorphicButton
                      variant="primary"
                      size="sm"
                      icon={Camera}
                      type="button"
                      onClick={handleSnapCamera}
                    >
                      Jepret
                    </SkeuomorphicButton>
                    <SkeuomorphicButton
                      variant="secondary"
                      size="sm"
                      icon={X}
                      type="button"
                      onClick={stopCamera}
                    >
                      Tutup
                    </SkeuomorphicButton>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2">
                    <SkeuomorphicButton
                      variant="primary"
                      size="sm"
                      icon={Upload}
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full"
                    >
                      {photoPreview ? 'Ganti Foto (Upload)' : 'Upload Foto'}
                    </SkeuomorphicButton>
                    <div className="grid grid-cols-2 gap-2">
                      <SkeuomorphicButton
                        variant="secondary"
                        size="sm"
                        icon={Camera}
                        type="button"
                        onClick={handleOpenCamera}
                      >
                        Kamera
                      </SkeuomorphicButton>
                      <SkeuomorphicButton
                        variant="secondary"
                        size="sm"
                        icon={photoPreview ? Trash2 : RotateCcw}
                        type="button"
                        disabled={!photoPreview}
                        onClick={handleRemovePhoto}
                      >
                        Hapus Foto
                      </SkeuomorphicButton>
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Format JPG, PNG, atau WebP (maks 5 MB). Gambar otomatis dioptimalkan sebelum
                disimpan.
              </p>
            </div>

            {/* Kolom Kanan: Data Personel & Finansial */}
            <div className="md:col-span-2 space-y-4">
              {/* Baris 1: Nama & Jam Kerja */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Lengkap *
                  </label>
                  <InsetInput
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Ahmad Rizki"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Jam Kerja / Hari (8–24 Jam)
                  </label>
                  <InsetInput
                    type="number"
                    min={1}
                    max={24}
                    value={workingHours}
                    onChange={(e) => setWorkingHours(Number(e.target.value))}
                  />
                </div>
              </div>

              {/* Baris 2: Username & Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Username Login {mode === 'create' ? '*' : ''}
                  </label>
                  <InsetInput
                    type="text"
                    required={mode === 'create'}
                    disabled={mode === 'edit'}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username.petugas"
                    className={mode === 'edit' ? 'opacity-70 cursor-not-allowed bg-slate-100' : ''}
                  />
                  {mode === 'edit' && (
                    <span className="text-[10px] text-slate-400 flex items-center space-x-1 mt-1">
                      <Info className="w-3 h-3" />
                      <span>Username tidak dapat diubah</span>
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {mode === 'create' ? 'Password Login *' : 'Password Baru (Opsional)'}
                  </label>
                  <InsetInput
                    type="password"
                    required={mode === 'create'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'create' ? 'Minimal 6 karakter' : 'Kosongkan jika tidak diganti'
                    }
                  />
                </div>
              </div>

              {/* Baris 3: Divisi/Posisi & Jabatan / No HP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Divisi / Posisi *
                  </label>
                  <select
                    required
                    value={posisi}
                    onChange={(e) => setPosisi(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-slate-300/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="Security">Satpam (Security)</option>
                    <option value="Cleaning Service">Cleaning Service</option>
                    <option value="Driver">Driver Logistik</option>
                    <option value="Staf">Staf Kantor</option>
                    <option value="Admin Area">Admin Area / Pengelola Site</option>
                  </select>
                </div>

                {posisi === 'Security' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Jabatan Security
                    </label>
                    <select
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-slate-300/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="ANGGOTA">Anggota</option>
                      <option value="KOMANDAN">Komandan Regu (Danru)</option>
                      <option value="CHIEF">Chief Security</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      No. HP / WhatsApp
                    </label>
                    <InsetInput
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                    />
                  </div>
                )}
              </div>

              {/* Baris 4: Area Penempatan & No HP (jika Security) / Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Penugasan Area / Site *
                  </label>
                  <select
                    required
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-slate-300/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {sites.length === 0 && <option value="">Belum ada data site</option>}
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {posisi === 'Security' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      No. HP / WhatsApp
                    </label>
                    <InsetInput
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Status Personel
                    </label>
                    <select
                      value={isActive ? 'active' : 'inactive'}
                      onChange={(e) => setIsActive(e.target.value === 'active')}
                      className="w-full bg-[#F8FAFC] border border-slate-300/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                )}
              </div>

              {posisi === 'Security' && mode === 'edit' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Status Personel
                    </label>
                    <select
                      value={isActive ? 'active' : 'inactive'}
                      onChange={(e) => setIsActive(e.target.value === 'active')}
                      className="w-full bg-[#F8FAFC] border border-slate-300/80 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Konfigurasi Gaji, Tunjangan & Potongan (6 Field Lengkap) */}
              <div className="pt-3 border-t border-slate-200">
                <span className="flex items-center space-x-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Pengaturan Gaji, Tunjangan & Potongan (Rp)</span>
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Gaji Bulanan
                    </label>
                    <InsetInput
                      type="text"
                      value={gajiPokok}
                      onChange={(e) => setGajiPokok(formatRupiah(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Tunjangan Bulanan
                    </label>
                    <InsetInput
                      type="text"
                      value={tunjangan}
                      onChange={(e) => setTunjangan(formatRupiah(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Lembur / Jam
                    </label>
                    <InsetInput
                      type="text"
                      value={lemburPerJam}
                      onChange={(e) => setLemburPerJam(formatRupiah(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Potongan BPJS
                    </label>
                    <InsetInput
                      type="text"
                      value={potonganBpjs}
                      onChange={(e) => setPotonganBpjs(formatRupiah(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Potongan Tidak Masuk
                    </label>
                    <InsetInput
                      type="text"
                      value={potonganAlpa}
                      onChange={(e) => setPotonganAlpa(formatRupiah(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                      Potongan Lupa Absen
                    </label>
                    <InsetInput
                      type="text"
                      value={potonganLupaAbsen}
                      onChange={(e) => setPotonganLupaAbsen(formatRupiah(e.target.value))}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
            <SkeuomorphicButton
              variant="secondary"
              size="md"
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Batal
            </SkeuomorphicButton>
            <SkeuomorphicButton
              variant="primary"
              size="md"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? 'Menyimpan...'
                : mode === 'create'
                  ? 'Simpan Personel'
                  : 'Simpan Perubahan'}
            </SkeuomorphicButton>
          </div>
        </form>
      </div>
    </div>
  );
};
