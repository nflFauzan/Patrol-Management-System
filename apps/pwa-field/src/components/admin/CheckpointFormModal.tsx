import React, { useEffect, useMemo, useState } from 'react';
import type {
  CheckpointCategory,
  CheckpointMasterItem,
  Site,
} from '@patrol/types';
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Lock,
  QrCode,
  X,
} from 'lucide-react';
import { checkpointsApi } from '../../services/api';
import {
  CHECKPOINT_CATEGORY_OPTIONS,
  generateCheckpointQrToken,
  getCategoryMeta,
} from '../../utils/checkpointQr';

interface CheckpointFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  sites: Site[];
  lockedSiteId?: string;
  initialCheckpoint?: CheckpointMasterItem | null;
  onClose: () => void;
  onSuccess: (checkpoint: CheckpointMasterItem, mode: 'create' | 'edit') => Promise<void> | void;
}

const MAX_NAME_LEN = 100;
const MAX_LOC_LEN = 150;
const MAX_TASK_LEN = 500;

const INPUT_CLASS =
  'w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 disabled:opacity-65 disabled:cursor-not-allowed transition-colors';

const LABEL_CLASS = 'block text-xs font-medium text-[#A1A1A6] mb-1.5';

export const CheckpointFormModal: React.FC<CheckpointFormModalProps> = ({
  isOpen,
  mode,
  sites,
  lockedSiteId,
  initialCheckpoint,
  onClose,
  onSuccess,
}) => {
  const activeSites = useMemo(
    () => sites.filter((s) => s.isActive !== false),
    [sites],
  );

  const [siteId, setSiteId] = useState('');
  const [category, setCategory] = useState<CheckpointCategory>('Security');
  const [name, setName] = useState('');
  const [locationDetail, setLocationDetail] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [qrCodeToken, setQrCodeToken] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSiteLocked = Boolean(lockedSiteId);

  useEffect(() => {
    if (!isOpen) return;

    setFormError(null);
    setCopiedToken(false);

    if (mode === 'edit' && initialCheckpoint) {
      const resolvedSiteId = lockedSiteId || initialCheckpoint.siteId || '';
      const matchedCat = getCategoryMeta(initialCheckpoint.category).value;
      setSiteId(resolvedSiteId);
      setCategory(matchedCat);
      setName(initialCheckpoint.name || '');
      setLocationDetail(initialCheckpoint.locationDetail || '');
      setTaskDescription(initialCheckpoint.taskDescription || '');
      setQrCodeToken(initialCheckpoint.qrCodeToken || '');
      return;
    }

    const defaultSite =
      activeSites.find((s) => s.id === lockedSiteId) ||
      activeSites[0] ||
      sites[0];
    const initialSiteId = lockedSiteId || defaultSite?.id || '';
    setSiteId(initialSiteId);
    setCategory('Security');
    setName('');
    setLocationDetail('');
    setTaskDescription('');
    setQrCodeToken(generateCheckpointQrToken(defaultSite?.code));
  }, [isOpen, mode, initialCheckpoint, lockedSiteId, activeSites, sites]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const categoryMeta = getCategoryMeta(category);

  const handleSiteChange = (nextSiteId: string) => {
    if (isSiteLocked) return;
    setSiteId(nextSiteId);
    if (mode === 'create') {
      const targetSite = sites.find((s) => s.id === nextSiteId);
      setQrCodeToken(generateCheckpointQrToken(targetSite?.code));
    }
  };

  const handleCopyToken = async () => {
    if (!qrCodeToken) return;
    try {
      await navigator.clipboard.writeText(qrCodeToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // Clipboard API unavailable in headless or restricted context
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveSiteId = lockedSiteId || siteId;
    const cleanName = name.trim();

    if (!effectiveSiteId) {
      setFormError('Area / Site wajib dipilih terlebih dahulu.');
      return;
    }
    if (!cleanName) {
      setFormError('Nama Checkpoint wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      let saved: CheckpointMasterItem;
      if (mode === 'edit' && initialCheckpoint) {
        saved = await checkpointsApi.update(initialCheckpoint.id, {
          siteId: effectiveSiteId,
          category,
          name: cleanName,
          locationDetail: locationDetail.trim(),
          taskDescription: taskDescription.trim(),
        });
      } else {
        saved = await checkpointsApi.create({
          siteId: effectiveSiteId,
          category,
          name: cleanName,
          locationDetail: locationDetail.trim(),
          taskDescription: taskDescription.trim(),
          qrCodeToken: qrCodeToken.trim() || undefined,
        });
      }

      await onSuccess(saved, mode);
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message;
      setFormError(
        Array.isArray(msg)
          ? msg.join(', ')
          : msg || 'Gagal menyimpan data checkpoint. Periksa kembali isian Anda.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const siteOptions = activeSites.length > 0 ? activeSites : sites;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkpoint-form-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="animate-surface-enter bg-[#1A1A1D] rounded-[14px] max-w-lg w-full shadow-2xl border border-[#2E2E32] overflow-hidden my-auto">
        <div className="bg-[#141417] border-b border-[#2E2E32] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#D4A84B]/15 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B] shrink-0">
              <QrCode className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="checkpoint-form-modal-title"
                className="text-sm font-semibold text-[#F5F5F7] truncate"
              >
                {mode === 'edit' ? 'Edit Checkpoint QR' : 'Tambah Checkpoint QR Baru'}
              </h2>
              <p className="text-[11px] text-[#A1A1A6] truncate">
                {isSiteLocked
                  ? 'Area terkunci ke lokasi detail aktif'
                  : 'Atur titik patroli, sanitasi, atau armada per area & divisi'}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Tutup modal form checkpoint"
            onClick={() => !isSubmitting && onClose()}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {formError && (
            <div
              role="alert"
              className="p-3 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {/* 1. Area / Site */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="cp-site-id" className="text-xs font-medium text-[#A1A1A6]">
                Area / Site <span className="text-[#FF3B30]">*</span>
              </label>
              {isSiteLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#D4A84B]/10 border border-[#D4A84B]/30 text-[11px] font-medium text-[#D4A84B]">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Area Terkunci
                </span>
              )}
            </div>
            <select
              id="cp-site-id"
              required
              disabled={isSiteLocked}
              value={lockedSiteId || siteId}
              onChange={(e) => handleSiteChange(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Pilih Area / Site</option>
              {siteOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          {/* 2. Divisi / Kategori (Locked 3 choices) */}
          <div>
            <label htmlFor="cp-category" className={LABEL_CLASS}>
              Divisi / Kategori <span className="text-[#FF3B30]">*</span>
            </label>
            <select
              id="cp-category"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value as CheckpointCategory)}
              className={INPUT_CLASS}
            >
              {CHECKPOINT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* 3. Nama Checkpoint */}
          <div>
            <label htmlFor="cp-name" className={LABEL_CLASS}>
              Nama Checkpoint <span className="text-[#FF3B30]">*</span>
            </label>
            <input
              id="cp-name"
              type="text"
              required
              maxLength={MAX_NAME_LEN}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={categoryMeta.placeholders.name}
              className={INPUT_CLASS}
            />
          </div>

          {/* 4. Detail Lokasi */}
          <div>
            <label htmlFor="cp-location-detail" className={LABEL_CLASS}>
              Detail Lokasi
            </label>
            <input
              id="cp-location-detail"
              type="text"
              maxLength={MAX_LOC_LEN}
              value={locationDetail}
              onChange={(e) => setLocationDetail(e.target.value)}
              placeholder={categoryMeta.placeholders.locationDetail}
              className={INPUT_CLASS}
            />
          </div>

          {/* 5. Deskripsi Tugas */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="cp-task-description" className="text-xs font-medium text-[#A1A1A6]">
                Deskripsi Tugas (Tampil saat QR di-scan)
              </label>
              <span className="text-[11px] tabular-nums text-[#6B6B70]">
                {MAX_TASK_LEN - taskDescription.length} tersisa
              </span>
            </div>
            <textarea
              id="cp-task-description"
              rows={3}
              maxLength={MAX_TASK_LEN}
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder={categoryMeta.placeholders.taskDescription}
              className="w-full bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors resize-y"
            />
          </div>

          {/* 6. QR Code Token (Auto-generated Read-only) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="cp-qr-token" className="text-xs font-medium text-[#A1A1A6]">
                Kode Token QR (Otomatis)
              </label>
              <span className="text-[11px] text-[#6B6B70]">Hanya-baca</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="cp-qr-token"
                type="text"
                readOnly
                value={qrCodeToken}
                aria-readonly="true"
                className="flex-1 min-h-[44px] bg-[#0B0B0D] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 font-mono text-[13px] text-[#D4A84B] select-all focus:outline-none focus:border-[#D4A84B]"
              />
              <button
                type="button"
                onClick={handleCopyToken}
                aria-label="Salin kode token QR"
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                {copiedToken ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34C759]" aria-hidden="true" />
                    <span className="text-[#34C759]">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#A1A1A6]" aria-hidden="true" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-[#6B6B70] mt-1">
              {mode === 'edit'
                ? 'Token dikunci permanen agar stiker QR yang sudah dicetak tetap valid.'
                : 'Token unik dibuat otomatis dan disematkan ke dalam tautan QR stiker.'}
            </p>
          </div>

          <div className="flex justify-end items-center gap-2 pt-3 border-t border-[#2E2E32]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>{mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Checkpoint'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
