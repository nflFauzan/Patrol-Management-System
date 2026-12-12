import React, { useEffect, useState } from 'react';
import type { CheckpointMasterItem } from '@patrol/types';
import { Check, Download, Printer, Shield, Sparkles, Truck, X } from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import { getCategoryMeta, getCheckpointQrPayloadUrl } from '../../utils/checkpointQr';
import { downloadCheckpointStickerPng } from '../../utils/checkpointStickerPng';
import { PrintPortal } from '../ui/PrintPortal';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface PrintCheckpointQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  checkpoint: CheckpointMasterItem | null;
}

function renderDivisionIcon(category: string, className = 'w-4 h-4') {
  const norm = (category || '').toLowerCase();
  if (norm.includes('clean')) return <Sparkles className={className} aria-hidden="true" />;
  if (norm.includes('driver')) return <Truck className={className} aria-hidden="true" />;
  return <Shield className={className} aria-hidden="true" />;
}

export const PrintCheckpointQrModal: React.FC<PrintCheckpointQrModalProps> = ({
  isOpen,
  onClose,
  checkpoint,
}) => {
  const [downloadedPng, setDownloadedPng] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const dialogRef = useDialogAccessibility(isOpen && Boolean(checkpoint), onClose);

  useEffect(() => {
    setDownloadedPng(false);
    setDownloadError(null);
  }, [checkpoint, isOpen]);

  if (!isOpen || !checkpoint) return null;

  const token = checkpoint.qrCodeToken || checkpoint.id;
  const qrUrl = getCheckpointQrPayloadUrl(token);
  const categoryMeta = getCategoryMeta(checkpoint.category);

  const handleDownloadPng = () => {
    setDownloadError(null);
    try {
      downloadCheckpointStickerPng(checkpoint);
      setDownloadedPng(true);
      setTimeout(() => setDownloadedPng(false), 2200);
    } catch (err: any) {
      setDownloadError(err?.message || 'Gagal mengunduh gambar PNG stiker.');
    }
  };

  const renderStickerCard = (id?: string) => (
    <div
      id={id}
      className="print-avoid-break w-[320px] bg-white text-[#0B0B0D] border-2 border-[#0B0B0D] rounded-[8px] p-4 flex flex-col items-center text-center shadow-xl print:shadow-none print:mx-auto"
    >
      <div className="w-full flex items-center justify-between border-b border-black/15 pb-2 mb-3">
        <span className="text-[10px] font-bold tracking-wider uppercase text-neutral-700">
          PT Berdikari Maju Selaras
        </span>
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white whitespace-nowrap"
          style={{ backgroundColor: categoryMeta.stickerAccent }}
        >
          {renderDivisionIcon(checkpoint.category, 'w-3 h-3')}
          <span>{categoryMeta.shortLabel}</span>
        </span>
      </div>

      <div className="bg-white p-2 border border-black/20 rounded">
        <QrCodeSvg value={qrUrl} size={230} className="mx-auto" />
      </div>

      <div className="w-full border-t border-black/15 mt-3 pt-3 space-y-1">
        <p className="text-sm font-extrabold uppercase tracking-wide text-black leading-snug">
          {checkpoint.name}
        </p>
        {checkpoint.locationDetail && (
          <p className="text-xs font-medium text-neutral-700">
            {checkpoint.locationDetail}
          </p>
        )}
        <p className="text-xs font-bold text-neutral-900">
          {checkpoint.siteName || 'Area Operasional'}
        </p>
        <p className="text-[10px] font-mono text-neutral-600 pt-1 tracking-wider">
          TOKEN: {token}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-single-qr-title"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="animate-surface-enter bg-[#1A1A1D] rounded-[14px] max-w-md w-full border border-[#2E2E32] shadow-2xl overflow-hidden my-auto focus:outline-none"
        >
          <div className="px-5 py-4 bg-[#141417] border-b border-[#2E2E32] flex items-center justify-between">
            <div>
              <h2 id="print-single-qr-title" className="text-sm font-semibold text-[#F5F5F7]">
                Cetak Stiker QR Checkpoint
              </h2>
              <p className="text-[11px] text-[#A1A1A6]">
                Pratinjau label tempel fisik siap cetak kertas atau unduh PNG
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup modal cetak QR"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-6 bg-[#111113] flex flex-col items-center gap-3">
            {renderStickerCard()}
            {downloadError && (
              <p role="alert" className="text-xs text-[#FF6B63]">
                {downloadError}
              </p>
            )}
          </div>

          <div className="p-4 bg-[#141417] border-t border-[#2E2E32] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="min-h-[44px] px-3.5 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {downloadedPng ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#34C759]" aria-hidden="true" />
                  <span className="text-[#34C759]">PNG Terunduh</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                  <span>Unduh PNG Stiker</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-autofocus="true"
              onClick={() => window.print()}
              className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Cetak Stiker QR</span>
            </button>
          </div>
        </div>
      </div>

      <PrintPortal>
        <div className="w-full py-6 flex justify-center bg-white">
          {renderStickerCard('printable-single-qr')}
        </div>
      </PrintPortal>
    </>
  );
};
