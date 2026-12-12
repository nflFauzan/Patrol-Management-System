import React from 'react';
import type { CheckpointMasterItem } from '@patrol/types';
import { Printer, Shield, Sparkles, Truck, X } from 'lucide-react';
import { QrCodeSvg } from './QrCodeSvg';
import { getCategoryMeta, getCheckpointQrPayloadUrl } from '../../utils/checkpointQr';
import { PrintPortal } from '../ui/PrintPortal';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';

interface BatchPrintCheckpointQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteName: string;
  categoryLabel: string;
  items: CheckpointMasterItem[];
}

function renderDivisionIcon(category: string, className = 'w-3 h-3') {
  const norm = (category || '').toLowerCase();
  if (norm.includes('clean')) return <Sparkles className={className} aria-hidden="true" />;
  if (norm.includes('driver')) return <Truck className={className} aria-hidden="true" />;
  return <Shield className={className} aria-hidden="true" />;
}

export const BatchPrintCheckpointQrModal: React.FC<BatchPrintCheckpointQrModalProps> = ({
  isOpen,
  onClose,
  siteName,
  categoryLabel,
  items,
}) => {
  const dialogRef = useDialogAccessibility(isOpen, onClose);

  if (!isOpen) return null;

  const renderSheetContent = (isPrintView = false) => (
    <div
      id={isPrintView ? 'batch-print-container' : undefined}
      className={
        isPrintView
          ? 'w-full bg-white text-[#0B0B0D] p-2'
          : 'flex-1 overflow-y-auto p-6 bg-white text-[#0B0B0D]'
      }
    >
      <div className="text-center mb-5 pb-3 border-b border-neutral-300">
        <h3 className="text-base sm:text-lg font-extrabold uppercase tracking-wide text-black">
          Stiker QR Code Checkpoint Operasional
        </h3>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-neutral-700">
          <span>
            Area: <strong className="text-black">{siteName || 'Semua Area'}</strong>
          </span>
          <span>
            Divisi: <strong className="text-black">{categoryLabel || 'Semua Divisi'}</strong>
          </span>
          <span>
            Jumlah: <strong className="text-black tabular-nums">{items.length} Stiker</strong>
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="py-12 text-center text-xs text-neutral-500">
          Tidak ada checkpoint yang cocok dengan filter cetak saat ini.
        </div>
      ) : (
        <div
          className={
            isPrintView
              ? 'print-batch-grid grid grid-cols-4 gap-2'
              : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5'
          }
        >
          {items.map((item) => {
            const token = item.qrCodeToken || item.id;
            const qrUrl = getCheckpointQrPayloadUrl(token);
            const categoryMeta = getCategoryMeta(item.category);

            return (
              <div
                key={item.id}
                className="print-avoid-break border border-neutral-800 rounded-md p-2.5 bg-white flex flex-col items-center justify-between text-center min-h-[235px]"
              >
                <div className="w-full flex items-center justify-between gap-1 pb-1.5 border-b border-neutral-200 mb-2">
                  <span className="text-[9px] font-bold uppercase tracking-wide text-neutral-700 truncate">
                    {item.siteName || siteName || 'Area'}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase text-white shrink-0 whitespace-nowrap"
                    style={{ backgroundColor: categoryMeta.stickerAccent }}
                  >
                    {renderDivisionIcon(item.category, 'w-2.5 h-2.5')}
                    <span>{categoryMeta.shortLabel}</span>
                  </span>
                </div>

                <div className="bg-white p-1.5 border border-neutral-200 rounded">
                  <QrCodeSvg value={qrUrl} size={isPrintView ? 128 : 140} className="mx-auto" />
                </div>

                <div className="w-full border-t border-neutral-200 mt-2 pt-2 space-y-0.5">
                  <p className="text-xs font-extrabold uppercase text-black leading-tight line-clamp-2">
                    {item.name}
                  </p>
                  {item.locationDetail && (
                    <p className="text-[10px] text-neutral-600 truncate">
                      {item.locationDetail}
                    </p>
                  )}
                  <p className="text-[9px] font-mono text-neutral-600 truncate pt-0.5">
                    {token}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-print-qr-title"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="animate-surface-enter bg-[#1A1A1D] rounded-[14px] w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl border border-[#2E2E32] overflow-hidden focus:outline-none"
        >
          {/* Screen Topbar */}
          <div className="px-5 py-3.5 bg-[#141417] border-b border-[#2E2E32] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-[10px] bg-[#D4A84B]/15 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B]">
                <Printer className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="batch-print-qr-title" className="text-sm font-semibold text-[#F5F5F7]">
                  Pratinjau Cetak Stiker QR Kertas A4
                </h2>
                <p className="text-[11px] text-[#A1A1A6]">
                  Layout 4 kolom per baris siap potong ({items.length} stiker)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-autofocus="true"
                disabled={items.length === 0}
                onClick={() => window.print()}
                className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-50 text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Cetak Lembar A4</span>
              </button>
              <button
                type="button"
                aria-label="Tutup pratinjau cetak A4"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Screen Preview */}
          {renderSheetContent(false)}
        </div>
      </div>

      {/* Dedicated Print Portal outside animated/transformed modal */}
      <PrintPortal>{renderSheetContent(true)}</PrintPortal>
    </>
  );
};
