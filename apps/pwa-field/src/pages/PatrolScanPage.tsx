import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { checkpointsApi, cleaningApi, patrolApi } from '../services/api';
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
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [scannerAttempt, setScannerAttempt] = useState(0);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Post-scan activity state
  const [statusCondition, setStatusCondition] = useState<
    'Situasi Aman Terkendali' | 'Perlu Tindak Lanjut'
  >('Situasi Aman Terkendali');
  const [notes, setNotes] = useState('');

  // Cleaning checklist state defaults to false so officer explicitly inspects and checks each item
  const [cleanFloor, setCleanFloor] = useState(false);
  const [cleanTrash, setCleanTrash] = useState(false);
  const [cleanSupplies, setCleanSupplies] = useState(false);
  const [cleanOdor, setCleanOdor] = useState(false);

  // Evidence photo camera state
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

    const fetchGpsLocation = useCallback(() => {
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            setErrorMessage((prev) =>
              prev && prev.includes('GPS') ? null : prev,
            );
          },
          () => {
            setCoords(null);
            setErrorMessage(
              'Lokasi GPS belum terbaca. Aktifkan GPS perangkat lalu izinkan akses lokasi di pengaturan browser Anda.',
            );
          },
          { enableHighAccuracy: true, timeout: 8000 },
        );
      } else {
        setCoords(null);
        setErrorMessage('Perangkat tidak mendukung pembacaan lokasi GPS.');
      }
    }, []);

    useEffect(() => {
      fetchGpsLocation();
    }, [fetchGpsLocation]);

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
            setErrorMessage((prev) => (prev && prev.includes('Checkpoint') ? null : prev));
          }
        } catch {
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

    useEffect(() => {
      if (!scanSuccessModal) return;
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setScanSuccessModal(null);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [scanSuccessModal]);

    const handleDetectedPayload = (rawText: string) => {
      const cleanCode = parseCheckpointQrPayload(rawText);
      if (!cleanCode) {
        setErrorMessage('Kode pos tidak valid. Ketik kode pos atau pindai QR Code yang sesuai.');
        return;
      }
      setScanResult(cleanCode);
      setCameraError(null);
      setErrorMessage(null);
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => { });
      }
    };

          useEffect(() => {
            if (scanResult) return;
            let active = true;

            const startScanner = async () => {
              try {
                setCameraError(null);
                if (scannerRef.current && scannerRef.current.isScanning) {
                  await scannerRef.current.stop();
                }
                const scanner = new Html5Qrcode('reader-full');
                scannerRef.current = scanner;

                await scanner.start(
                  { facingMode },
                  { fps: 15, qrbox: { width: 220, height: 220 } },
                  (decodedText) => {
                    if (active) handleDetectedPayload(decodedText);
                  },
                  () => { },
                );
              } catch {
                if (!active) return;
                // Stay on scan screen and reveal manual code fallback instead of skipping to submit form
                setCameraError(
                  'Kamera tidak dapat dibuka. Untuk mengaktifkan kamera: tekan ikon gembok di bilah alamat browser ➔ Pengaturan Situs ➔ Izinkan Kamera. Anda juga bisa mengetik Kode Pos secara manual di bawah ini.',
                );
                setShowManualInput(true);
              }
            };

        startScanner();

          return () => {
            active = false;
            if (scannerRef.current && scannerRef.current.isScanning) {
              scannerRef.current.stop().catch(() => { });
            }
          };
      }, [facingMode, scanResult, scannerAttempt]);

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
          photoVideoRef.current.play().catch(() => { });
        }
      }, 50);
    } catch {
      setErrorMessage(
        'Kamera foto bukti tidak dapat dibuka. Izinkan akses kamera pada browser atau lanjutkan tanpa foto jika tidak mendesak.',
      );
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
    setManualCodeInput('');
    setPhotoDataUrl(null);
    setStatusCondition('Situasi Aman Terkendali');
    setNotes('');
    setCleanFloor(false);
    setCleanTrash(false);
    setCleanSupplies(false);
    setCleanOdor(false);
    setErrorMessage(null);
    if (searchParams.has('code') || searchParams.has('token')) {
      setSearchParams({});
    }
  };

  const isCleaningContext =
    (user?.division || '').toUpperCase().includes('CLEAN') ||
    (resolvedCheckpoint?.category || '').toLowerCase().includes('clean');

  const handleSubmitPatrol = async () => {
    if (!scanResult || !scanResult.trim()) {
      setErrorMessage('Kode Pos wajib dipindai atau diketik terlebih dahulu sebelum mengirim laporan.');
      return;
    }
    if (!coords) {
      setErrorMessage('Koordinat GPS belum terbaca. Aktifkan GPS lalu tekan "Ambil GPS Ulang".');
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
      qrPayload: scanResult.trim(),
      latitude: coords.lat,
      longitude: coords.lng,
      statusResult: statusCondition,
      notes: compiledNotes || undefined,
      photoKey: photoDataUrl || undefined,
    };

    if (!navigator.onLine) {
      await enqueueOfflineTransaction('PATROL_SCAN', payload);
      if (isCleaningContext) {
        await enqueueOfflineTransaction('CLEANING_CHECKLIST', {
          siteId,
          checkpointId: resolvedCheckpoint?.id,
          qrPayload: scanResult.trim(),
          floorCleaned: cleanFloor,
          trashEmptied: cleanTrash,
          suppliesRestocked: cleanSupplies,
          odorNormal: cleanOdor,
          notes: notes.trim() || undefined,
          photoBase64: photoDataUrl || undefined,
        });
      }
      setScanSuccessModal({
        token: scanResult,
        checkpointName: resolvedCheckpoint?.name,
        time: `${timeStr} (Tersimpan Offline)`,
        status: statusCondition,
      });
      setIsSubmitting(false);
      return;
    }

    try {
      await patrolApi.recordScan(payload);
      if (isCleaningContext) {
        await cleaningApi
          .submitChecklist({
            siteId,
            checkpointId: resolvedCheckpoint?.id,
            qrPayload: scanResult.trim(),
            floorCleaned: cleanFloor,
            trashEmptied: cleanTrash,
            suppliesRestocked: cleanSupplies,
            odorNormal: cleanOdor,
            notes: notes.trim() || undefined,
            photoBase64: photoDataUrl || undefined,
          })
          .catch(() => { });
      }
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
          time: `${timeStr} (Tersimpan Offline)`,
          status: statusCondition,
        });
      } else {
        const msg = err?.response?.data?.message || 'Gagal mencatat laporan. Periksa Kode Pos atau GPS Anda.';
        setErrorMessage(Array.isArray(msg) ? msg.join(', ') : msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
      <div className="min-h-screen bg-[#E5E9EE] flex flex-col font-sans pb-10 text-slate-800">
        {/* Top Header App Bar */}
          <header className="sticky top-0 z-30 bg-[#E5E9EE]/90 backdrop-blur-md px-4 py-2.5 border-b border-slate-300/60 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                stopPhotoCamera();
                navigate('/dashboard');
              }}
              className="p-2 rounded-xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="text-center">
              <span className="font-extrabold text-sm text-slate-800 tracking-tight block">
                {isCleaningContext ? 'Scan Zona Kebersihan' : 'Scan Patroli'}
              </span>
              <span className="text-[10px] text-slate-500 font-medium">
                Verifikasi Titik Tugas Lapangan
              </span>
            </div>
            <div className="w-11" />
          </header>

          <OfflineStatusBar />

          <main className="px-4 pt-4 max-w-md mx-auto w-full flex-1 flex flex-col justify-between space-y-4">
              {!scanResult ? (
            <SurfaceCard className="p-4 space-y-4 flex flex-col items-center text-center">
                  {(cameraError || errorMessage) && (
                    <div
                      role="alert"
                      className="p-3 w-full bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl font-medium text-left space-y-2"
                    >
                      <p>{cameraError || errorMessage}</p>
                      {cameraError && (
                        <button
                          type="button"
                          onClick={() => setScannerAttempt((c) => c + 1)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Coba Kamera Lagi
                        </button>
                      )}
                    </div>
                  )}

                  {/* Scanner Viewfinder Box */}
                  <div className="relative w-full max-w-[300px] aspect-square rounded-3xl overflow-hidden bg-slate-900 border-2 border-slate-300 shadow-skeuo-inset flex items-center justify-center">
                    <div id="reader-full" className="w-full h-full object-cover" />
                        {!cameraError ? (
                          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                            <div className="w-52 h-52 relative border-2 border-sky-400/80 rounded-2xl shadow-sky-glow">
                              <span className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-sky-400 rounded-tl-md" />
                              <span className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-sky-400 rounded-tr-md" />
                              <span className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-sky-400 rounded-bl-md" />
                              <span className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-sky-400 rounded-br-md" />
                              <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-sky-400 to-transparent absolute top-1/2 -translate-y-1/2 animate-pulse" />
                            </div>
                          </div>
                      ) : (
                      <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center p-4 text-slate-300 space-y-2">
                        <Camera className="w-9 h-9 text-slate-400" />
                        <p className="text-xs font-bold text-white">Kamera Tidak Aktif</p>
                        <p className="text-[11px] text-slate-300">
                          Gunakan kotak Ketik Kode Pos di bawah untuk melanjutkan tugas.
                        </p>
                      </div>
              )}
                    </div>

                    <div className="space-y-1">
                      <h1 className="text-sm font-extrabold text-slate-800 tracking-tight">
                        Pindai QR Code Pos
                      </h1>
                      <p className="text-xs text-slate-500">
                        Arahkan kamera ke stiker QR di pos, atau ketik kode pos secara manual.
                      </p>
                    </div>

                      {/* Camera Controls with Clear Visible Labels */}
                      <div className="grid grid-cols-3 gap-2.5 w-full pt-1">
                        <button
                          type="button"
                          onClick={toggleFacingMode}
                          aria-label="Balik Kamera"
                          className="p-2.5 rounded-2xl bg-white border border-slate-300 shadow-skeuo-button-secondary text-slate-700 active:scale-95 transition min-h-[56px] flex flex-col items-center justify-center gap-1"
                        >
                          <SwitchCamera className="w-5 h-5" />
                          <span className="text-[10px] font-bold">Balik Kamera</span>
                        </button>

                        <button
                          type="button"
                          onClick={toggleTorch}
                aria-label="Senter Flash"
                          className={`p-2.5 rounded-2xl border transition active:scale-95 min-h-[56px] flex flex-col items-center justify-center gap-1 ${torchOn
                              ? 'bg-amber-400 text-slate-900 border-amber-500 shadow-md'
                              : 'bg-white border-slate-300 shadow-skeuo-button-secondary text-slate-700'
                }`}
              >
                        <Flashlight className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Senter</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowManualInput((prev) => !prev)}
                        aria-label="Ketik Kode Pos Manual"
                        className={`p-2.5 rounded-2xl border transition active:scale-95 min-h-[56px] flex flex-col items-center justify-center gap-1 ${showManualInput
                            ? 'bg-sky-50 border-sky-400 text-sky-800'
                            : 'bg-white border-slate-300 shadow-skeuo-button-secondary text-slate-700'
                          }`}
                      >
                        <Keyboard className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Ketik Kode</span>
                      </button>
                    </div>

                    {showManualInput && (
                          <div className="w-full pt-3 border-t border-slate-200 space-y-2 text-left">
                            <label htmlFor="manual-qr-code" className="block text-xs font-bold text-slate-700">
                              Ketik Kode Pos
                            </label>
                            <div className="flex gap-2">
                              <input
                                id="manual-qr-code"
                                type="text"
                                value={manualCodeInput}
                                onChange={(e) => setManualCodeInput(e.target.value)}
                                placeholder="Contoh: QR-HQ-GATE-01"
                                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleDetectedPayload(manualCodeInput)}
                                disabled={!manualCodeInput.trim()}
                                className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold disabled:opacity-50"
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
                                  <h1 className="text-sm font-extrabold text-slate-800 tracking-tight">
                                    {isLookingUp
                                ? 'Memuat Info Pos...'
                      : resolvedCheckpoint?.name || 'Verifikasi Hasil Tugas'}
                              </h1>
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
                                Kode Pos: <span className="font-mono font-bold text-slate-700">{scanResult}</span>
                              </p>
                            </div>
                          </div>
                          {resolvedCheckpoint && (
                            <StatusBadge variant="info">{resolvedCheckpoint.category}</StatusBadge>
                          )}
                      </div>

                    {!coords && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                        <p className="font-medium">
                          Koordinat GPS belum aktif. Nyalakan GPS agar laporan lokasi dapat tercatat.
                        </p>
                        <button
                          type="button"
                          onClick={fetchGpsLocation}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-bold"
                        >
                          Ambil GPS Ulang
                        </button>
                      </div>
                    )}

                    {/* Evidence Photo Section */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Foto Bukti Lokasi (Disarankan):
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoFacingMode('environment');
                                startPhotoCamera('environment');
                              }}
                              className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 min-h-[36px]"
                            >
                              Kamera Belakang
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoFacingMode('user');
                                startPhotoCamera('user');
                              }}
                              className="px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 min-h-[36px]"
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
                                className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                              >
                                <Camera className="w-4 h-4" />
                                <span>Ambil Foto ({photoFacingMode === 'environment' ? 'Belakang' : 'Depan'})</span>
                              </button>
                              <button
                                type="button"
                                onClick={stopPhotoCamera}
                                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-200 text-slate-700 text-xs font-bold"
                              >
                                Tutup
                              </button>
                            </div>
                          </div>
                        )}

                        {photoDataUrl && !isPhotoCameraActive && (
                          <div className="relative rounded-2xl overflow-hidden border border-slate-300 bg-slate-100">
                            <img src={photoDataUrl} alt="Bukti Lokasi" className="w-full max-h-48 object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhotoDataUrl(null)}
                              className="absolute top-2 right-2 px-3 py-1.5 rounded-lg bg-slate-900/80 text-white text-[10px] font-bold"
                            >
                              Hapus Foto
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Division-Adaptive Checklist for Cleaning Service */}
                      {isCleaningContext && (
                          <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1.5">
                            <p className="text-xs font-bold text-sky-900">Checklist Sanitasi Area (Centang yang Sudah Dikerjakan):</p>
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
                                className="w-full min-h-[40px] flex items-center gap-2.5 text-left text-xs text-slate-800 py-1.5 px-1 rounded-lg hover:bg-sky-100/60"
                              >
                                {item.val ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400 shrink-0" />
                                )}
                                <span className={item.val ? 'font-semibold text-slate-900' : 'text-slate-600'}>
                                  {item.label}
                                </span>
                              </button>
                            ))}
                          </div>
            )}

                          {/* Condition Selection */}
                          <div className="space-y-2.5">
                              <span className="block text-xs font-semibold text-slate-700">
                                Kondisi Lapangan / Hasil Pemeriksaan:
                          </span>

                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setStatusCondition('Situasi Aman Terkendali')}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between min-h-[76px] ${statusCondition === 'Situasi Aman Terkendali'
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-sm'
                                  : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                            <CheckCircle2
                              className={`w-5 h-5 mb-1 ${statusCondition === 'Situasi Aman Terkendali' ? 'text-emerald-600' : 'text-slate-400'
                                }`}
                            />
                            <span className="text-xs font-bold leading-tight">Aman Terkendali</span>
                            <span className="text-[10px] text-slate-500 mt-0.5">Tidak ada kejanggalan</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setStatusCondition('Perlu Tindak Lanjut')}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between min-h-[76px] ${statusCondition === 'Perlu Tindak Lanjut'
                                ? 'bg-amber-50 border-amber-500 text-amber-900 shadow-sm'
                                : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                          <AlertTriangle
                            className={`w-5 h-5 mb-1 ${statusCondition === 'Perlu Tindak Lanjut' ? 'text-amber-600' : 'text-slate-400'
                              }`}
                          />
                          <span className="text-xs font-bold leading-tight">Perlu Tindak Lanjut</span>
                          <span className="text-[10px] text-slate-500 mt-0.5">Ada temuan / kendala</span>
                        </button>
              </div>

                    {/* Notes with Character Counter */}
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between">
                          <label htmlFor="scan-notes" className="text-xs font-semibold text-slate-700 flex items-center space-x-1">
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
                        id="scan-notes"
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
                      <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-2 text-xs text-red-700">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
            )}

                      <div className="grid grid-cols-2 gap-2.5 pt-2">
                          <SkeuomorphicButton type="button" variant="secondary" className="min-h-[44px]" onClick={handleResetScan} icon={RotateCcw}>
                            Scan Ulang
                          </SkeuomorphicButton>

                          <SkeuomorphicButton
                            type="button"
                            variant="primary"
                            className="min-h-[44px]"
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
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
                  >
                    <div className="bg-white rounded-3xl max-w-xs w-full p-6 text-center space-y-4 shadow-soft-xl border border-slate-200">
                      <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto shadow-md ${scanSuccessModal.status === 'Perlu Tindak Lanjut'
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
                  : 'Pos Terverifikasi!'}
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
                        className="w-full min-h-[44px]"
                        onClick={() => {
                          setScanSuccessModal(null);
                          navigate('/patrol-active');
                        }}
                      >
                        Lihat Progress Hari Ini
                      </SkeuomorphicButton>
                      <SkeuomorphicButton
                        variant="secondary"
                        className="w-full min-h-[44px]"
                        onClick={() => {
                          setScanSuccessModal(null);
                          navigate('/dashboard');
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
