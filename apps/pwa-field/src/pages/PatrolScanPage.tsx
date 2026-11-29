import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { parseCheckpointQrPayload } from '@patrol/types';
import {
  ArrowLeft,
  Flashlight,
  SwitchCamera,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  Send,
  FileText,
  Camera,
  MapPin,
  CheckSquare,
  Square,
  Keyboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { checkpointsApi, patrolApi } from '../services/api';
import { enqueueOfflineTransaction } from '../services/offlineQueue';
import { OfflineStatusBar } from '../components/OfflineStatusBar';
import { SurfaceCard } from '../components/ui/SurfaceCard';
import { SkeuomorphicButton } from '../components/ui/SkeuomorphicButton';
import { StatusBadge } from '../components/ui/StatusBadge';

interface ResolvedCheckpoint {
  id: string;
  siteId?: string;
  siteName?: string;
  name: string;
  category: string;
  locationDetail?: string;
  taskDescription?: string;
  qrCodeToken?: string;
}

const MAX_NOTES_LENGTH = 250;

export const PatrolScanPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const initialCodeParam = searchParams.get('code') || searchParams.get('token') || '';
  const initialParsedCode = initialCodeParam ? parseCheckpointQrPayload(initialCodeParam) : '';

  const [scanResult, setScanResult] = useState<string | null>(initialParsedCode || null);
  const [resolvedCheckpoint, setResolvedCheckpoint] = useState<ResolvedCheckpoint | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(!initialParsedCode);
  const [torchOn, setTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Post-scan activity state
  const [statusCondition, setStatusCondition] = useState<'Situasi Aman Terkendali' | 'Perlu Tindak Lanjut'>(
    'Situasi Aman Terkendali',
  );
  const [notes, setNotes] = useState('');

  // Cleaning checklist state (shown for CLEANING division or Cleaning Service checkpoints)
  const [cleanFloor, setCleanFloor] = useState(true);
  const [cleanTrash, setCleanTrash] = useState(true);
  const [cleanSupplies, setCleanSupplies] = useState(true);
  const [cleanOdor, setCleanOdor] = useState(true);

  // Evidence photo camera state (matching patroli.site/cek.php)
  const [photoFacingMode, setPhotoFacingMode] = useState<'environment' | 'user'>('environment');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [isPhotoCameraActive, setIsPhotoCameraActive] = useState(false);
  const photoVideoRef = useRef<HTMLVideoElement | null>(null);
  const photoStreamRef = useRef<MediaStream | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scanSuccessModal, setScanSuccessModal] = useState<{
    token: string;
    checkpointName?: string;
    time: string;
    status: string;
  } | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  // Capture GPS coordinates on load
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => {
          setCoords(null);
          setErrorMessage('Lokasi GPS tidak tersedia. Aktifkan izin lokasi/GPS perangkat sebelum mengirim patroli.');
        },
        { enableHighAccuracy: true, timeout: 8000 },
      );
    } else {
      setCoords(null);
      setErrorMessage('Perangkat tidak mendukung Geolocation GPS.');
    }
  }, []);

  // Resolve checkpoint metadata whenever scanResult changes
  useEffect(() => {
    if (!scanResult) {
      setResolvedCheckpoint(null);
      return;
    }

    let cancelled = false;
    const lookup = async () => {
      setIsLookingUp(true);
      try {
        const cp = await checkpointsApi.getByQrToken(scanResult);
        if (!cancelled && cp && cp.id) {
          setResolvedCheckpoint(cp);
          setErrorMessage((prev) =>
            prev && prev.includes('Checkpoint') ? null : prev,
          );
        }
      } catch {
        // Offline or not found yet — still allow offline queue or show clear message on submit
        if (!cancelled) {
          setResolvedCheckpoint(null);
        }
      } finally {
        if (!cancelled) setIsLookingUp(false);
      }
    };

    lookup();
    return () => {
      cancelled = true;
    };
  }, [scanResult]);

  const handleDetectedPayload = (rawText: string) => {
    const cleanCode = parseCheckpointQrPayload(rawText);
    if (!cleanCode) return;
    setScanResult(cleanCode);
    setIsScanning(false);
    setErrorMessage(null);
    if (scannerRef.current && scannerRef.current.isScanning) {
      scannerRef.current.stop().catch(console.error);
    }
  };

  const startScanner = async (mode: 'environment' | 'user') => {
    try {
      if (scannerRef.current && scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      const scannerId = 'reader-full';
      const scanner = new Html5Qrcode(scannerId);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: mode },
        { fps: 15, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          handleDetectedPayload(decodedText);
        },
        () => {
          // Scanning frame
        },
      );
      setErrorMessage((prev) => (prev && prev.includes('Kamera') ? null : prev));
    } catch {
      setErrorMessage('Kamera tidak dapat digunakan. Pastikan izin kamera diberikan atau masukkan kode manual.');
      setShowManualInput(true);
      setIsScanning(false);
    }
  };

  useEffect(() => {
    if (isScanning) {
      startScanner(facingMode);
    }
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(console.error);
      }
    };
  }, [facingMode, isScanning]);

  // Evidence photo camera management
  const stopPhotoCamera = () => {
    if (photoStreamRef.current) {
      photoStreamRef.current.getTracks().forEach((t) => t.stop());
      photoStreamRef.current = null;
    }
    setIsPhotoCameraActive(false);
  };

  const startPhotoCamera = async (mode: 'environment' | 'user') => {
    try {
      stopPhotoCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      photoStreamRef.current = stream;
      setIsPhotoCameraActive(true);
      setTimeout(() => {
        if (photoVideoRef.current) {
          photoVideoRef.current.srcObject = stream;
          photoVideoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setErrorMessage('Gagal membuka kamera foto bukti. Pastikan izin kamera diberikan.');
      setIsPhotoCameraActive(false);
    }
  };

  useEffect(() => {
    return () => {
      stopPhotoCamera();
    };
  }, []);

  const handleCaptureEvidencePhoto = () => {
    if (!photoVideoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = photoVideoRef.current.videoWidth || 640;
    canvas.height = photoVideoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(photoVideoRef.current, 0, 0, canvas.width, canvas.height);
      setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.65));
      stopPhotoCamera();
    }
  };

  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const toggleTorch = async () => {
    try {
      if (scannerRef.current && (scannerRef.current as any).applyVideoConstraints) {
        const nextTorch = !torchOn;
        await (scannerRef.current as any).applyVideoConstraints({
          advanced: [{ torch: nextTorch }],
        });
        setTorchOn(nextTorch);
      } else {
        setTorchOn(!torchOn);
      }
    } catch {
      setTorchOn(!torchOn);
    }
  };

  const handleResetScan = () => {
    stopPhotoCamera();
    setScanResult(null);
    setResolvedCheckpoint(null);
    setPhotoDataUrl(null);
    setStatusCondition('Situasi Aman Terkendali');
    setNotes('');
    setErrorMessage(null);
    if (searchParams.has('code') || searchParams.has('token')) {
      setSearchParams({});
    }
    setIsScanning(true);
  };

  const isCleaningContext =
    (user?.division || '').toUpperCase().includes('CLEAN') ||
    (resolvedCheckpoint?.category || '').toLowerCase().includes('clean');

  const handleSubmitPatrol = async () => {
    if (!scanResult) return;
    if (!coords) {
      setErrorMessage('Koordinat GPS belum diperoleh. Pastikan GPS aktif lalu muat ulang halaman.');
      return;
    }
    if (statusCondition === 'Perlu Tindak Lanjut' && !notes.trim()) {
      setErrorMessage('Catatan temuan wajib diisi jika kondisi Perlu Tindak Lanjut.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    const now = new Date();
    const timeStr =
      now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
    const siteId = resolvedCheckpoint?.siteId || user?.siteId || '';

    let compiledNotes = notes.trim();
    if (isCleaningContext) {
      const checklistSummary = [
        `Lantai:${cleanFloor ? 'OK' : 'Belum'}`,
        `Sampah:${cleanTrash ? 'OK' : 'Belum'}`,
        `Perlengkapan:${cleanSupplies ? 'OK' : 'Belum'}`,
        `Aroma:${cleanOdor ? 'OK' : 'Belum'}`,
      ].join(', ');
      compiledNotes = compiledNotes
        ? `[Sanitasi: ${checklistSummary}] ${compiledNotes}`
        : `[Sanitasi: ${checklistSummary}]`;
    }

    const payload = {
      siteId,
      checkpointId: resolvedCheckpoint?.id,
      qrPayload: scanResult,
      latitude: coords.lat,
      longitude: coords.lng,
      statusResult: statusCondition,
      notes: compiledNotes || undefined,
      photoKey: photoDataUrl || undefined,
    };

    if (!navigator.onLine) {
      await enqueueOfflineTransaction('PATROL_SCAN', payload);
      setScanSuccessModal({
        token: scanResult,
        checkpointName: resolvedCheckpoint?.name,
        time: `${timeStr} (Offline)`,
        status: statusCondition,
      });
      setIsSubmitting(false);
      return;
    }

    try {
      await patrolApi.recordScan(payload);
      setScanSuccessModal({
        token: scanResult,
        checkpointName: resolvedCheckpoint?.name,
        time: timeStr,
        status: statusCondition,
      });
    } catch (err: any) {
      const isNetworkErr = !err.response || err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED';
      if (isNetworkErr) {
        await enqueueOfflineTransaction('PATROL_SCAN', payload);
        setScanSuccessModal({
          token: scanResult,
          checkpointName: resolvedCheckpoint?.name,
          time: `${timeStr} (Offline)`,
          status: statusCondition,
        });
      } else {
        const msg = err?.response?.data?.message || 'Gagal mencatat patroli. Periksa QR Code atau GPS Anda.';
        setErrorMessage(Array.isArray(msg) ? msg.join(', ') : msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E5E9EE] flex flex-col font-sans select-none pb-8 text-slate-800">
      {/* Top Header App Bar */}
      <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-3 border-b border-slate-300/60 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            stopPhotoCamera();
            navigate('/validasi-patroli/');
          }}
          className="p-2 rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
          aria-label="Kembali"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="text-center">
          <span className="font-extrabold text-sm text-slate-800 tracking-tight block">Scan Patroli</span>
          <span className="text-[10px] text-slate-500 font-medium">Semua Divisi Operasional</span>
        </div>
        <div className="w-10" />
      </header>

      <OfflineStatusBar />

      <main className="px-4 pt-4 max-w-md mx-auto w-full flex-1 flex flex-col justify-between space-y-4">
        {isScanning ? (
          <SurfaceCard className="p-4 space-y-4 flex flex-col items-center text-center">
            {errorMessage && (
              <div className="p-3 w-full bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
                {errorMessage}
              </div>
            )}

            {/* Scanner Viewfinder Box */}
            <div className="relative w-full max-w-[300px] aspect-square rounded-3xl overflow-hidden bg-slate-900 border-2 border-slate-300 shadow-skeuo-inset flex items-center justify-center">
              <div id="reader-full" className="w-full h-full object-cover" />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-52 h-52 relative border-2 border-sky-400/80 rounded-2xl shadow-sky-glow">
                  <span className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-sky-400 rounded-tl-md" />
                  <span className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-sky-400 rounded-tr-md" />
                  <span className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-sky-400 rounded-bl-md" />
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-sky-400 rounded-br-md" />
                  <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-sky-400 to-transparent absolute top-1/2 -translate-y-1/2 animate-pulse" />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-slate-800 tracking-tight">
                Scan QR Code Checkpoint
              </h2>
              <p className="text-xs text-slate-500">
                Arahkan kamera ke QR Code di lokasi pos atau gunakan kamera HP bawaan
              </p>
            </div>

            {/* Camera Controls */}
            <div className="flex items-center justify-center space-x-3 pt-1">
              <button
                type="button"
                onClick={toggleFacingMode}
                className="p-3 rounded-2xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[48px] min-w-[48px] flex items-center justify-center"
                title="Ganti Kamera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={toggleTorch}
                className={`p-3.5 rounded-2xl border transition active:scale-95 min-h-[48px] min-w-[48px] flex items-center justify-center ${
                  torchOn
                    ? 'bg-amber-400 text-slate-900 border-amber-500 shadow-md'
                    : 'bg-white border-slate-300 shadow-skeuo-button-secondary text-slate-700'
                }`}
                title="Senter Flash"
              >
                <Flashlight className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={() => setShowManualInput((prev) => !prev)}
                className="p-3 rounded-2xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[48px] min-w-[48px] flex items-center justify-center"
                title="Input Kode Manual"
              >
                <Keyboard className="w-5 h-5" />
              </button>
            </div>

            {showManualInput && (
              <div className="w-full pt-2 border-t border-slate-200 space-y-2 text-left">
                <label className="text-[11px] font-bold text-slate-600">
                  Input Token / URL QR Manual:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    placeholder="Contoh: QR-HQ-GATE-01"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleDetectedPayload(manualCodeInput)}
                    disabled={!manualCodeInput.trim()}
                    className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    Proses
                  </button>
                </div>
              </div>
            )}
          </SurfaceCard>
        ) : (
          /* Post-Scan Checkpoint Verification & Activity Form */
          <SurfaceCard className="p-5 space-y-4">
            {/* Checkpoint Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-start space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-800 tracking-tight">
                    {isLookingUp
                      ? 'Memuat Info Checkpoint...'
                      : resolvedCheckpoint?.name || 'Verifikasi Hasil Patroli'}
                  </h2>
                  {resolvedCheckpoint ? (
                    <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-sky-600 shrink-0" />
                      <span>
                        {resolvedCheckpoint.locationDetail || resolvedCheckpoint.category}
                        {resolvedCheckpoint.siteName ? ` • ${resolvedCheckpoint.siteName}` : ''}
                      </span>
                    </p>
                  ) : null}
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Kode QR: <span className="font-mono font-bold text-slate-700">{scanResult}</span>
                  </p>
                </div>
              </div>
              {resolvedCheckpoint && (
                <StatusBadge variant="info">{resolvedCheckpoint.category}</StatusBadge>
              )}
            </div>

            {/* Evidence Photo Section (Matching patroli.site/cek.php) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Foto Bukti Lokasi (Opsional / Disarankan):
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFacingMode('environment');
                      startPhotoCamera('environment');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700"
                  >
                    Kamera Belakang
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoFacingMode('user');
                      startPhotoCamera('user');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700"
                  >
                    Kamera Depan
                  </button>
                </div>
              </div>

              {isPhotoCameraActive && (
                <div className="space-y-2">
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-300">
                    <video ref={photoVideoRef} className="w-full h-full object-cover" playsInline muted />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleCaptureEvidencePhoto}
                      className="flex-1 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Ambil Foto ({photoFacingMode === 'environment' ? 'Belakang' : 'Depan'})</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopPhotoCamera}
                      className="px-3 py-2.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {photoDataUrl && !isPhotoCameraActive && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-100">
                  <img src={photoDataUrl} alt="Bukti Patroli" className="w-full max-h-48 object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(null)}
                    className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-bold"
                  >
                    Hapus Foto
                  </button>
                </div>
              )}
            </div>

            {/* Division-Adaptive Checklist for Cleaning Service */}
            {isCleaningContext && (
              <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-2">
                <p className="text-xs font-bold text-sky-900">Checklist Sanitasi Area:</p>
                {[
                  { label: 'Lantai bersih & dipel', val: cleanFloor, set: setCleanFloor },
                  { label: 'Tempat sampah kosong', val: cleanTrash, set: setCleanTrash },
                  { label: 'Sabun / tisu terisi', val: cleanSupplies, set: setCleanSupplies },
                  { label: 'Pengharum & aroma normal', val: cleanOdor, set: setCleanOdor },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => item.set(!item.val)}
                    className="w-full flex items-center gap-2 text-left text-xs text-slate-800 py-1"
                  >
                    {item.val ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={item.val ? 'font-semibold' : 'text-slate-500'}>{item.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Condition Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-700">
                Kondisi Lapangan / Hasil Pemeriksaan:
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStatusCondition('Situasi Aman Terkendali')}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                    statusCondition === 'Situasi Aman Terkendali'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-sm'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <CheckCircle2
                    className={`w-5 h-5 mb-1 ${
                      statusCondition === 'Situasi Aman Terkendali' ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-bold leading-tight">Aman Terkendali</span>
                  <span className="text-[10px] text-slate-500 mt-0.5">Tidak ada kejanggalan</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusCondition('Perlu Tindak Lanjut')}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                    statusCondition === 'Perlu Tindak Lanjut'
                      ? 'bg-amber-50 border-amber-500 text-amber-900 shadow-sm'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <AlertTriangle
                    className={`w-5 h-5 mb-1 ${
                      statusCondition === 'Perlu Tindak Lanjut' ? 'text-amber-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="text-xs font-bold leading-tight">Perlu Tindak Lanjut</span>
                  <span className="text-[10px] text-slate-500 mt-0.5">Ada temuan / kendala</span>
                </button>
              </div>

              {/* Notes with Character Counter */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 flex items-center space-x-1">
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {statusCondition === 'Perlu Tindak Lanjut'
                        ? 'Catatan Temuan (Wajib):'
                        : 'Catatan Aktivitas (Opsional):'}
                    </span>
                  </label>
                  <span className="text-[10px] font-medium text-slate-500">
                    {MAX_NOTES_LENGTH - notes.length} karakter tersisa
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={MAX_NOTES_LENGTH}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    statusCondition === 'Perlu Tindak Lanjut'
                      ? 'Jelaskan kondisi pos, pintu terbuka, lampu padam, atau fasilitas rusak...'
                      : 'Tambahkan keterangan situasi jika diperlukan...'
                  }
                  className="w-full bg-[#F8FAFC] border border-slate-300 rounded-xl p-3 text-xs text-slate-800 shadow-[inset_0_2px_4px_rgba(0,0,0,0.06)] focus:outline-none focus:bg-white focus:border-sky-500"
                />
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-2 text-xs text-red-700">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <SkeuomorphicButton type="button" variant="secondary" onClick={handleResetScan} icon={RotateCcw}>
                Scan Ulang
              </SkeuomorphicButton>

              <SkeuomorphicButton
                type="button"
                variant="primary"
                onClick={handleSubmitPatrol}
                disabled={isSubmitting || (statusCondition === 'Perlu Tindak Lanjut' && !notes.trim())}
                icon={Send}
              >
                {isSubmitting ? 'Menyimpan...' : 'Kirim Laporan'}
              </SkeuomorphicButton>
            </div>
          </SurfaceCard>
        )}
      </main>

      {/* SUCCESS CONFIRMATION MODAL */}
      {scanSuccessModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-xs w-full p-6 text-center space-y-4 shadow-soft-xl border border-slate-200">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-md ${
                scanSuccessModal.status === 'Perlu Tindak Lanjut'
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-500 text-white'
              }`}
            >
              {scanSuccessModal.status === 'Perlu Tindak Lanjut' ? (
                <AlertTriangle className="w-9 h-9" />
              ) : (
                <CheckCircle2 className="w-9 h-9" />
              )}
            </div>

            <div>
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                {scanSuccessModal.status === 'Perlu Tindak Lanjut'
                  ? 'Temuan Insiden Dilaporkan!'
                  : 'Checkpoint Terverifikasi!'}
              </h3>
              {scanSuccessModal.checkpointName && (
                <p className="text-xs font-bold text-slate-700 mt-1">{scanSuccessModal.checkpointName}</p>
              )}
              <p className="text-xs text-slate-500 mt-0.5">{scanSuccessModal.time}</p>
              <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-mono font-bold break-all">
                {scanSuccessModal.token}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <SkeuomorphicButton
                variant="primary"
                className="w-full"
                onClick={() => {
                  setScanSuccessModal(null);
                  navigate('/validasi-patroli/patrol-active');
                }}
              >
                Lihat Progress Patroli
              </SkeuomorphicButton>
              <SkeuomorphicButton
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setScanSuccessModal(null);
                  navigate('/validasi-patroli/');
                }}
              >
                Kembali ke Beranda
              </SkeuomorphicButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
