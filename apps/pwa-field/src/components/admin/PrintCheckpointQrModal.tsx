import React, { useEffect, useState } from 'react';
import type { CheckpointMasterItem } from '@patrol/types';
import { Check, Copy, Printer, Shield, Sparkles, Truck, X } from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import { getCategoryMeta, getCheckpointQrPayloadUrl } from '../../utils/checkpointQr';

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
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setCopiedUrl(false);
  }, [checkpoint, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !checkpoint) return null;

  const token = checkpoint.qrCodeToken || checkpoint.id;
  const qrUrl = getCheckpointQrPayloadUrl(token);
  const categoryMeta = getCategoryMeta(checkpoint.category);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-single-qr-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-single-qr,
          #printable-single-qr * {
            visibility: visible !important;
          }
          #printable-single-qr {
            position: fixed !important;
            left: 50% !important;
            top: 50% !important;
            transform: translate(-50%, -50%) !important;
            margin: 0 !important;
            background-color: #FFFFFF !important;
            border: 2px solid #000000 !important;
            box-shadow: none !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="animate-surface-enter bg-[#1A1A1D] rounded-[14px] max-w-md w-full border border-[#2E2E32] shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-4 bg-[#141417] border-b border-[#2E2E32] flex items-center justify-between no-print">
          <div>
            <h2 id="print-single-qr-title" className="text-sm font-semibold text-[#F5F5F7]">
              Cetak Stiker QR Checkpoint
            </h2>
            <p className="text-[11px] text-[#A1A1A6]">
              Pratinjau label tempel fisik siap scan kamera &amp; aplikasi
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal cetak QR"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 bg-[#111113] flex justify-center">
          <div
            id="printable-single-qr"
            className="w-[320px] bg-white text-[#0B0B0D] border-2 border-[#0B0B0D] rounded-[8px] p-4 flex flex-col items-center text-center shadow-xl"
          >
            <div className="w-full flex items-center justify-between border-b border-black/15 pb-2 mb-3">
              <span className="text-[10px] font-bold tracking-wider uppercase text-neutral-700">
                PT Berdikari Maju Selaras
              </span>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white"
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
        </div>

        <div className="p-4 bg-[#141417] border-t border-[#2E2E32] flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="min-h-[44px] px-3.5 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
          >
            {copiedUrl ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#34C759]" aria-hidden="true" />
                <span className="text-[#34C759]">Link Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#A1A1A6]" aria-hidden="true" />
                <span>Salin Link Scan</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Cetak Stiker QR</span>
          </button>
        </div>
      </div>
    </div>
  );
};
