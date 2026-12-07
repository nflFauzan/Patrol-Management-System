import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { CheckpointMasterItem, Site } from '@patrol/types';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  MapPin,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { CheckpointFormModal } from '../../components/admin/CheckpointFormModal';
import { DeleteCheckpointConfirmModal } from '../../components/admin/DeleteCheckpointConfirmModal';
import { PrintCheckpointQrModal } from '../../components/admin/PrintCheckpointQrModal';
import { BatchPrintCheckpointQrModal } from '../../components/admin/BatchPrintCheckpointQrModal';
import { useAuth } from '../../context/AuthContext';
import { checkpointsApi, sitesApi } from '../../services/api';
import { CHECKPOINT_CATEGORY_OPTIONS, getCategoryMeta } from '../../utils/checkpointQr';

const CHECKPOINT_MANAGER_ROLES = new Set([
  'ADMIN_SUPER',
  'ADMIN_AREA',
  'OPS_MANAGER',
  'SITE_SUPERVISOR',
  'SUPER_ADMIN',
]);

function DivisionGlyph({ category }: { category: string }) {
  const norm = (category || '').toLowerCase();
  if (norm.includes('clean')) return <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  if (norm.includes('driver')) return <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  return <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
}

export const AdminCheckpointsPage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [sites, setSites] = useState<Site[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointMasterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filterSiteId, setFilterSiteId] = useState<string>(searchParams.get('siteId') || '');
  const [filterCategory, setFilterCategory] = useState<string>(searchParams.get('category') || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [formModalState, setFormModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    checkpoint: CheckpointMasterItem | null;
  }>({ isOpen: false, mode: 'create', checkpoint: null });

  const [deleteTarget, setDeleteTarget] = useState<CheckpointMasterItem | null>(null);
  const [printSingleTarget, setPrintSingleTarget] = useState<CheckpointMasterItem | null>(null);
  const [isBatchPrintOpen, setIsBatchPrintOpen] = useState(false);

  const canManage = Boolean(user?.role && CHECKPOINT_MANAGER_ROLES.has(user.role));

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sitesRes, checkpointsRes] = await Promise.all([
        sitesApi.getAll(false),
        checkpointsApi.getAll(),
      ]);
      setSites(Array.isArray(sitesRes) ? sitesRes : []);
      setCheckpoints(Array.isArray(checkpointsRes) ? checkpointsRes : []);
    } catch (err: any) {
      setLoadError(
        err?.response?.data?.message ||
          err?.message ||
          'Gagal memuat data Checkpoint QR dari server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSiteFilterChange = (nextSiteId: string) => {
    setFilterSiteId(nextSiteId);
    setCurrentPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextSiteId) nextParams.set('siteId', nextSiteId);
    else nextParams.delete('siteId');
    setSearchParams(nextParams, { replace: true });
  };

  const handleCategoryFilterChange = (nextCategory: string) => {
    setFilterCategory(nextCategory);
    setCurrentPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextCategory) nextParams.set('category', nextCategory);
    else nextParams.delete('category');
    setSearchParams(nextParams, { replace: true });
  };

  const siteScopedList = useMemo(() => {
    if (!filterSiteId) return checkpoints;
    return checkpoints.filter((cp) => cp.siteId === filterSiteId);
  }, [checkpoints, filterSiteId]);

  const divisionCounts = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: siteScopedList.length,
      Security: 0,
      'Cleaning Service': 0,
      Driver: 0,
    };
    for (const cp of siteScopedList) {
      const canonical = getCategoryMeta(cp.category).value;
      counts[canonical] = (counts[canonical] || 0) + 1;
    }
    return counts;
  }, [siteScopedList]);

  const filteredList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return siteScopedList.filter((cp) => {
      if (filterCategory) {
        const canonical = getCategoryMeta(cp.category).value;
        if (canonical !== filterCategory) return false;
      }
      if (!q) return true;
      return (
        cp.name.toLowerCase().includes(q) ||
        (cp.locationDetail || '').toLowerCase().includes(q) ||
        (cp.taskDescription || '').toLowerCase().includes(q) ||
        (cp.siteName || '').toLowerCase().includes(q) ||
        cp.qrCodeToken.toLowerCase().includes(q)
      );
    });
  }, [siteScopedList, filterCategory, searchTerm]);

  const totalEntries = filteredList.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, safePage]);

  const selectedSiteName = useMemo(() => {
    if (!filterSiteId) return 'Semua Area';
    return sites.find((s) => s.id === filterSiteId)?.name || 'Area Terpilih';
  }, [filterSiteId, sites]);

  const handleCopyToken = async (cp: CheckpointMasterItem) => {
    try {
      await navigator.clipboard.writeText(cp.qrCodeToken);
      setCopiedId(cp.id);
      setTimeout(() => setCopiedId((prev) => (prev === cp.id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <UnifiedShell title="Data Induk Checkpoint QR">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Opsi B Sub-Navigation Rail */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Navigasi Master Lokasi dan Checkpoint"
            className="inline-flex bg-[#1A1A1D] border border-[#2E2E32] rounded-[12px] p-1 gap-1"
          >
            <Link
              to="/lokasi"
              className="min-h-[40px] px-4 rounded-[9px] text-xs font-medium text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] inline-flex items-center gap-2 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Area &amp; Site ({sites.length})</span>
            </Link>
            <Link
              to="/lokasi/checkpoint"
              aria-current="page"
              className="min-h-[40px] px-4 rounded-[9px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-2"
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Checkpoint QR ({checkpoints.length})</span>
            </Link>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsBatchPrintOpen(true)}
              disabled={filteredList.length === 0}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] disabled:opacity-50 border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
              <span>Cetak Stiker QR A4 ({filteredList.length})</span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() =>
                  setFormModalState({ isOpen: true, mode: 'create', checkpoint: null })
                }
                className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Checkpoint</span>
              </button>
            )}
          </div>
        </div>

        {toast && (
          <div
            role="status"
            className="animate-surface-enter bg-[#34C759]/10 border border-[#34C759]/30 px-4 py-3 rounded-[10px] text-xs flex justify-between items-center gap-3"
          >
            <span className="font-medium flex items-center gap-2 text-[#F5F5F7]">
              <Check className="w-4 h-4 text-[#34C759] shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </span>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={() => setToast(null)}
              className="text-[#A1A1A6] hover:text-[#F5F5F7] p-1 rounded"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Main Enterprise Surface */}
        <section className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[12px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pb-4 border-b border-[#2E2E32]">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-semibold text-[#F5F5F7]">
                Daftar Titik Checkpoint &amp; Stiker QR
              </h2>
              <p className="text-xs text-[#A1A1A6]">
                Kelola pos patroli Security, zona sanitasi Cleaning Service, dan pool armada Driver
                secara terpisah per Area.
              </p>
            </div>

            {/* Interactive Division Filter Strip */}
            <div
              role="group"
              aria-label="Filter cepat divisi checkpoint"
              className="flex flex-wrap sm:flex-nowrap items-center gap-1 bg-[#111113] border border-[#2E2E32] rounded-[10px] p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleCategoryFilterChange('')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors tabular-nums ${
                  filterCategory === ''
                    ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                    : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                }`}
              >
                Semua ({divisionCounts.ALL})
              </button>
              {CHECKPOINT_CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleCategoryFilterChange(opt.value)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors tabular-nums ${
                    filterCategory === opt.value
                      ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                      : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                  }`}
                >
                  <DivisionGlyph category={opt.value} />
                  <span>
                    {opt.shortLabel} ({divisionCounts[opt.value] || 0})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="filter-cp-site" className="sr-only">
                Filter berdasarkan Area
              </label>
              <select
                id="filter-cp-site"
                value={filterSiteId}
                onChange={(e) => handleSiteFilterChange(e.target.value)}
                className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2 text-xs font-medium text-[#F5F5F7] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
              >
                <option value="">Semua Area ({sites.length})</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-cp-category" className="sr-only">
                Filter berdasarkan Divisi
              </label>
              <select
                id="filter-cp-category"
                value={filterCategory}
                onChange={(e) => handleCategoryFilterChange(e.target.value)}
                className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2 text-xs font-medium text-[#F5F5F7] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
              >
                <option value="">Semua Divisi</option>
                {CHECKPOINT_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                aria-label="Cari checkpoint QR"
                placeholder="Cari pos, detail lokasi, atau token QR..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] pl-9 pr-9 py-2 text-xs text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  aria-label="Hapus kata kunci pencarian"
                  onClick={() => {
                    setSearchTerm('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A1A1A6] hover:text-[#F5F5F7]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {loadError && (
            <div className="p-4 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[#FF3B30]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={loadData}
                className="min-h-[36px] px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] font-medium inline-flex items-center gap-1.5 hover:border-[#D4A84B]/50"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Muat Ulang</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5 py-2" aria-label="Memuat daftar checkpoint">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-[10px] bg-[#111113] border border-[#2E2E32] animate-pulse"
                />
              ))}
            </div>
          ) : paginatedList.length === 0 ? (
            <div className="py-12 px-4 rounded-[10px] bg-[#111113] border border-[#2E2E32] text-center space-y-3">
              <div className="w-11 h-11 rounded-[10px] bg-[#242428] border border-[#2E2E32] flex items-center justify-center mx-auto text-[#D4A84B]">
                <QrCode className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="text-sm font-semibold text-[#F5F5F7]">
                  {checkpoints.length === 0
                    ? 'Belum ada Checkpoint QR terdaftar'
                    : 'Tidak ada checkpoint yang cocok dengan filter'}
                </p>
                <p className="text-xs text-[#A1A1A6]">
                  {checkpoints.length === 0
                    ? 'Buat titik checkpoint pertama untuk mulai mencetak stiker QR dan mengaktifkan pemindaian lapangan.'
                    : 'Ubah pilihan Area, Divisi, atau kata kunci pencarian untuk menampilkan data lain.'}
                </p>
              </div>
              <div className="pt-1 flex justify-center gap-2">
                {checkpoints.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleSiteFilterChange('');
                      handleCategoryFilterChange('');
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    className="min-h-[40px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] hover:border-[#D4A84B]/50"
                  >
                    Reset Filter
                  </button>
                ) : (
                  canManage && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormModalState({ isOpen: true, mode: 'create', checkpoint: null })
                      }
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Checkpoint Pertama</span>
                    </button>
                  )
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-[10px] border border-[#2E2E32] bg-[#111113]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#2E2E32] bg-[#141417] text-[#A1A1A6] font-semibold text-[11px]">
                      <th className="py-3.5 px-4">Checkpoint &amp; Lokasi</th>
                      <th className="py-3.5 px-4">Area / Site</th>
                      <th className="py-3.5 px-4">Divisi</th>
                      <th className="py-3.5 px-4">Deskripsi Tugas</th>
                      <th className="py-3.5 px-4">Kode QR</th>
                      <th className="py-3.5 px-4 text-center w-36">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E2E32]/70">
                    {paginatedList.map((cp) => {
                      const catMeta = getCategoryMeta(cp.category);
                      return (
                        <tr
                          key={cp.id}
                          className="hover:bg-[#242428]/55 transition-colors"
                        >
                          <td className="py-3.5 px-4 align-top">
                            <p className="font-semibold text-[13px] text-[#F5F5F7]">
                              {cp.name}
                            </p>
                            <p className="text-[11px] text-[#A1A1A6] mt-0.5">
                              {cp.locationDetail || 'Tanpa detail lokasi'}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <Link
                              to={`/lokasi/detail/${cp.siteId}`}
                              className="inline-flex items-center gap-1.5 font-medium text-[#F5F5F7] hover:text-[#D4A84B] transition-colors"
                            >
                              <Building2 className="w-3.5 h-3.5 text-[#D4A84B] shrink-0" aria-hidden="true" />
                              <span>{cp.siteName || 'Lihat Area'}</span>
                            </Link>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${catMeta.badgeClass}`}
                            >
                              <DivisionGlyph category={cp.category} />
                              <span>{catMeta.shortLabel}</span>
                            </span>
                          </td>

                          <td className="py-3.5 px-4 align-top max-w-xs">
                            <p className="text-[#A1A1A6] line-clamp-2 leading-relaxed">
                              {cp.taskDescription || '-'}
                            </p>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-[11px] whitespace-nowrap bg-[#1A1A1D] border border-[#2E2E32] px-2.5 py-1 rounded-md text-[#D4A84B]">
                                {cp.qrCodeToken}
                              </span>
                              <button
                                type="button"
                                aria-label={`Salin token ${cp.qrCodeToken}`}
                                title="Salin Kode QR"
                                onClick={() => handleCopyToken(cp)}
                                className="min-w-[30px] min-h-[30px] flex items-center justify-center rounded-md text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428] transition-colors"
                              >
                                {copiedId === cp.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#34C759]" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPrintSingleTarget(cp)}
                                aria-label={`Cetak QR ${cp.name}`}
                                title="Cetak Stiker QR"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#242428] hover:bg-[#2E2E32] text-[#F5F5F7] border border-[#2E2E32] hover:border-[#D4A84B]/50 transition-colors"
                              >
                                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>

                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFormModalState({
                                        isOpen: true,
                                        mode: 'edit',
                                        checkpoint: cp,
                                      })
                                    }
                                    aria-label={`Edit ${cp.name}`}
                                    title="Edit Checkpoint"
                                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#242428] hover:bg-[#2E2E32] text-[#D4A84B] border border-[#2E2E32] hover:border-[#D4A84B]/50 transition-colors"
                                  >
                                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(cp)}
                                    aria-label={`Hapus ${cp.name}`}
                                    title="Nonaktifkan Checkpoint"
                                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 text-[#FF3B30] border border-[#FF3B30]/25 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden space-y-3">
                {paginatedList.map((cp) => {
                  const catMeta = getCategoryMeta(cp.category);
                  return (
                    <div
                      key={cp.id}
                      className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-4 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-[#F5F5F7] break-words">
                            {cp.name}
                          </p>
                          <p className="text-[11px] text-[#A1A1A6]">
                            {cp.locationDetail || 'Tanpa detail lokasi'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${catMeta.badgeClass}`}
                        >
                          <DivisionGlyph category={cp.category} />
                          <span>{catMeta.shortLabel}</span>
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <Link
                          to={`/lokasi/detail/${cp.siteId}`}
                          className="inline-flex items-center gap-1.5 text-[#D4A84B] font-medium"
                        >
                          <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{cp.siteName || 'Lihat Area'}</span>
                        </Link>
                        {cp.taskDescription && (
                          <p className="text-[#A1A1A6] leading-relaxed">{cp.taskDescription}</p>
                        )}
                        <p className="font-mono text-[11px] text-[#F5F5F7]">
                          Kode QR: <span className="text-[#D4A84B]">{cp.qrCodeToken}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#2E2E32]">
                        <button
                          type="button"
                          onClick={() => setPrintSingleTarget(cp)}
                          className="min-h-[44px] flex-1 px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cetak QR</span>
                        </button>

                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setFormModalState({
                                  isOpen: true,
                                  mode: 'edit',
                                  checkpoint: cp,
                                })
                              }
                              className="min-h-[44px] px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#D4A84B] font-semibold inline-flex items-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cp)}
                              className="min-h-[44px] px-3 rounded-lg bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] font-semibold inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Pagination */}
          {!loading && totalEntries > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A1A1A6] pt-2 border-t border-[#2E2E32]">
              <div className="tabular-nums">
                Menampilkan {(safePage - 1) * pageSize + 1}-
                {Math.min(safePage * pageSize, totalEntries)} dari {totalEntries} checkpoint
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Halaman sebelumnya"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-[#2E2E32] bg-[#111113] text-[#F5F5F7] disabled:opacity-40 hover:border-[#D4A84B]/50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={`min-w-[36px] min-h-[36px] px-2 flex items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      safePage === pg
                        ? 'bg-[#D4A84B] text-[#0B0B0D]'
                        : 'border border-[#2E2E32] bg-[#111113] text-[#A1A1A6] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {pg}
                  </button>
                ))}

                <button
                  type="button"
                  aria-label="Halaman berikutnya"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-[#2E2E32] bg-[#111113] text-[#F5F5F7] disabled:opacity-40 hover:border-[#D4A84B]/50 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <CheckpointFormModal
        isOpen={formModalState.isOpen}
        mode={formModalState.mode}
        sites={sites}
        initialCheckpoint={formModalState.checkpoint}
        onClose={() => setFormModalState({ isOpen: false, mode: 'create', checkpoint: null })}
        onSuccess={async (saved, mode) => {
          setToast(
            mode === 'edit'
              ? `Checkpoint "${saved.name}" berhasil diperbarui.`
              : `Checkpoint "${saved.name}" (${saved.qrCodeToken}) berhasil ditambahkan.`,
          );
          await loadData();
        }}
      />

      <DeleteCheckpointConfirmModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={async (deleted) => {
          setToast(`Checkpoint "${deleted.name}" berhasil dinonaktifkan.`);
          await loadData();
        }}
      />

      <PrintCheckpointQrModal
        isOpen={Boolean(printSingleTarget)}
        checkpoint={printSingleTarget}
        onClose={() => setPrintSingleTarget(null)}
      />

      <BatchPrintCheckpointQrModal
        isOpen={isBatchPrintOpen}
        siteName={selectedSiteName}
        categoryLabel={filterCategory || 'Semua Divisi'}
        items={filteredList}
        onClose={() => setIsBatchPrintOpen(false)}
      />
    </UnifiedShell>
  );
};
