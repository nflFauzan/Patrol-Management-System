import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { CheckpointMasterItem } from '@patrol/types';
import { parseCheckpointQrPayload } from '@patrol/types';
import {
  AlertCircle,
  ArrowLeft,
  Info,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { PrintCheckpointQrModal } from '../../components/admin/PrintCheckpointQrModal';
import { checkpointsApi } from '../../services/api';
import { getCategoryMeta } from '../../utils/checkpointQr';

/**
 * Role-aware inspection screen shown when an Admin / Supervisor opens a
 * physical checkpoint QR deep-link (/patrol-scan?code=...).
 * Prevents management accounts from submitting field officer patrol reports
 * while giving them immediate read-only inspection & sticker print controls.
 */
export const AdminCheckpointInspectPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const rawCode = searchParams.get('code') || searchParams.get('token') || '';
  const parsedToken = rawCode ? parseCheckpointQrPayload(rawCode) : '';

  const [checkpoint, setCheckpoint] = useState<CheckpointMasterItem | null>(null);
  const [loading, setLoading] = useState(Boolean(parsedToken));
  const [error, setError] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  useEffect(() => {
    if (!parsedToken) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    setError(null);
    checkpointsApi
      .getByQrToken(parsedToken)
      .then((res: CheckpointMasterItem) => {
        if (!mounted) return;
        setCheckpoint(res);
      })
      .catch((err: any) => {
        if (!mounted) return;
        setError(
          err?.response?.data?.message ||
            'Titik checkpoint QR tidak ditemukan atau sudah dinonaktifkan.',
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [parsedToken]);

  const categoryMeta = checkpoint ? getCategoryMeta(checkpoint.category) : null;

  return (
    <UnifiedShell title="Inspeksi Titik Checkpoint QR">
      <div className="max-w-3xl mx-auto space-y-5 animate-surface-enter">
        <div
          role="note"
          className="rounded-[12px] border border-[#D4A84B]/35 bg-[#D4A84B]/10 p-4 flex items-start gap-3"
        >
          <Info className="w-5 h-5 text-[#D4A84B] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-xs text-[#F5F5F7]">
            <p className="font-semibold text-[#D4A84B]">
              Mode Inspeksi Admin — Tautan QR Khusus Petugas Lapangan
            </p>
            <p className="text-[#A1A1A6] leading-relaxed">
              Tautan QR ini dirancang untuk dipindai oleh akun petugas operasional (Satpam,
              Cleaning Service, atau Driver) di lokasi fisik. Sebagai akun manajemen, Anda
              diarahkan ke pratinjau inspeksi ini dan tidak dapat mengirim laporan patroli lapangan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/lokasi/checkpoint"
            className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Data Induk Checkpoint QR</span>
          </Link>

          {checkpoint && (
            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-xs font-semibold text-[#0B0B0D] inline-flex items-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Cetak / Unduh Stiker QR</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-10 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#D4A84B]" />
            <p className="text-xs text-[#A1A1A6]">Memuat metadata titik checkpoint...</p>
          </div>
        ) : !parsedToken ? (
          <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-8 text-center space-y-2">
            <QrCode className="w-10 h-10 text-[#6B6B70] mx-auto" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F5F5F7]">
              Tidak Ada Kode QR Checkpoint yang Dipilih
            </h2>
            <p className="text-xs text-[#A1A1A6]">
              Buka halaman Data Induk Checkpoint QR untuk mengelola, mencetak, atau mengunduh stiker
              QR pos patroli.
            </p>
          </div>
        ) : error || !checkpoint ? (
          <div
            role="alert"
            className="rounded-[14px] border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-6 flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-[#FF6B63] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#F5F5F7]">Checkpoint Tidak Ditemukan</p>
              <p className="text-xs text-[#A1A1A6]">
                {error || `Kode token "${parsedToken}" tidak terdaftar pada sistem.`}
              </p>
            </div>
          </div>
        ) : (
          <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2E2E32] pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#F5F5F7]">{checkpoint.name}</h2>
                  {categoryMeta && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${categoryMeta.badgeClass}`}
                    >
                      {categoryMeta.shortLabel}
                    </span>
                  )}
                </div>
                {checkpoint.locationDetail && (
                  <p className="text-xs text-[#A1A1A6]">{checkpoint.locationDetail}</p>
                )}
              </div>

              <span className="px-2.5 py-1 rounded-md bg-[#111113] border border-[#2E2E32] font-mono text-xs text-[#D4A84B]">
                {checkpoint.qrCodeToken || parsedToken}
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3.5 space-y-1">
                <dt className="text-[#A1A1A6] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                  <span>Area / Site Penempatan</span>
                </dt>
                <dd className="font-semibold text-[#F5F5F7]">
                  {checkpoint.siteId ? (
                    <Link
                      to={`/lokasi/detail/${checkpoint.siteId}`}
                      className="text-[#D4A84B] hover:underline"
                    >
                      {checkpoint.siteName || 'Lihat Detail Area'}
                    </Link>
                  ) : (
                    checkpoint.siteName || 'Area Operasional'
                  )}
                </dd>
              </div>

              <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3.5 space-y-1">
                <dt className="text-[#A1A1A6] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#34C759]" aria-hidden="true" />
                  <span>Status Titik Pos</span>
                </dt>
                <dd className="font-semibold text-[#34C759]">Aktif — Siap Dipindai Petugas</dd>
              </div>

              <div className="sm:col-span-2 rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3.5 space-y-1">
                <dt className="text-[#A1A1A6]">Instruksi Tugas Lapangan</dt>
                <dd className="text-[#F5F5F7] leading-relaxed">
                  {checkpoint.taskDescription || 'Tidak ada instruksi tambahan.'}
                </dd>
              </div>
            </dl>
          </section>
        )}
      </div>

      <PrintCheckpointQrModal
        isOpen={printOpen}
        onClose={() => setPrintOpen(false)}
        checkpoint={checkpoint}
      />
    </UnifiedShell>
  );
};

export default AdminCheckpointInspectPage;
