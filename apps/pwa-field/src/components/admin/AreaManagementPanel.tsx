import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { Site } from '@patrol/types';
import {
  Plus,
  Pencil,
  Trash2,
  MapPin,
  AlertTriangle,
  Check,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Phone,
  RefreshCw,
} from 'lucide-react';
import { DeleteAreaConfirmModal } from './DeleteAreaConfirmModal';

interface AreaManagementPanelProps {
  sites: Site[];
  loading: boolean;
  loadError: string | null;
  canManage: boolean;
  onRefresh: () => Promise<void>;
}

export const AreaManagementPanel: React.FC<AreaManagementPanelProps> = ({
  sites,
  loading,
  loadError,
  canManage,
  onRefresh,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [pageSize] = useState<number>(8);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    const stateToast = (location.state as any)?.toast;
    if (stateToast) {
      setSuccessToast(stateToast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    sites.forEach((s) => {
      if (s.isActive === false) inactive += 1;
      else active += 1;
    });
    return { total: sites.length, active, inactive };
  }, [sites]);

  const filteredSites = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sites.filter((s) => {
      const isSiteActive = s.isActive !== false;
      if (statusFilter === 'ACTIVE' && !isSiteActive) return false;
      if (statusFilter === 'INACTIVE' && isSiteActive) return false;

      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.code && s.code.toLowerCase().includes(q)) ||
        (s.address && s.address.toLowerCase().includes(q)) ||
        (s.city && s.city.toLowerCase().includes(q)) ||
        (s.facilityType && s.facilityType.toLowerCase().includes(q)) ||
        (s.picName && s.picName.toLowerCase().includes(q)) ||
        (s.picPhone && s.picPhone.toLowerCase().includes(q))
      );
    });
  }, [sites, searchTerm, statusFilter]);

  const totalEntries = filteredSites.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedSites = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredSites.slice(start, start + pageSize);
  }, [filteredSites, safePage, pageSize]);

  return (
    <div className="w-full space-y-4">
      {successToast && (
        <div
          role="status"
          className="animate-surface-enter bg-[#34C759]/10 border border-[#34C759]/30 text-[#34C759] px-4 py-3 rounded-[10px] text-xs flex justify-between items-center gap-3"
        >
          <span className="font-medium flex items-center gap-2 text-[#F5F5F7]">
            <Check className="w-4 h-4 text-[#34C759] shrink-0" aria-hidden="true" />
            <span>{successToast}</span>
          </span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setSuccessToast(null)}
            className="text-[#A1A1A6] hover:text-[#F5F5F7] p-1 rounded"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[12px] p-4 sm:p-5 space-y-4">
        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-4 border-b border-[#2E2E32]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-semibold text-[#F5F5F7]">
                Daftar Area &amp; Konfigurasi Shift
              </h2>
              {!canManage && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#2E2E32] text-[11px] font-medium text-[#A1A1A6]">
                  Mode Baca Saja
                </span>
              )}
            </div>
            <p className="text-xs text-[#A1A1A6]">
              Klik nama area untuk melihat detail lokasi, peta geofence, jadwal shift, pos QR, dan personil.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                aria-label="Cari area atau site"
                placeholder="Cari area, kode, atau PIC..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-w-[230px] min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] pl-9 pr-9 py-2 text-xs text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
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

            <div
              role="group"
              aria-label="Filter status area"
              className="inline-flex bg-[#111113] border border-[#2E2E32] rounded-[10px] p-1 gap-1"
            >
              {(
                [
                  { key: 'ALL', label: `Semua (${counts.total})` },
                  { key: 'ACTIVE', label: `Aktif (${counts.active})` },
                  { key: 'INACTIVE', label: `Nonaktif (${counts.inactive})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(item.key);
                    setCurrentPage(1);
                  }}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === item.key
                      ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                      : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {canManage && (
              <Link
                to="/lokasi/area/tambah"
                className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Area</span>
              </Link>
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
              onClick={onRefresh}
              className="min-h-[36px] px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] font-medium flex items-center gap-1.5 hover:border-[#D4A84B]/50"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-2.5 py-2" aria-label="Memuat daftar area">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-[10px] bg-[#111113] border border-[#2E2E32] animate-pulse"
              />
            ))}
          </div>
        ) : paginatedSites.length === 0 ? (
          <div className="py-12 px-4 rounded-[10px] bg-[#111113] border border-[#2E2E32] text-center space-y-3">
            <div className="w-11 h-11 rounded-[10px] bg-[#242428] border border-[#2E2E32] flex items-center justify-center mx-auto text-[#D4A84B]">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm font-semibold text-[#F5F5F7]">
                {sites.length === 0
                  ? 'Belum ada Area atau Site terdaftar'
                  : 'Tidak ada area yang cocok dengan filter'}
              </p>
              <p className="text-xs text-[#A1A1A6]">
                {sites.length === 0
                  ? 'Tambahkan fasilitas pertama untuk mengatur titik geofence, kontak PIC, dan jadwal shift.'
                  : 'Ubah kata kunci pencarian atau pilih filter Semua untuk menampilkan area lain.'}
              </p>
            </div>
            <div className="pt-1 flex justify-center gap-2">
              {sites.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('ALL');
                    setCurrentPage(1);
                  }}
                  className="min-h-[40px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-medium text-[#F5F5F7] hover:border-[#D4A84B]/50"
                >
                  Reset Filter
                </button>
              ) : (
                canManage && (
                  <Link
                    to="/lokasi/area/tambah"
                    className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Tambah Area Pertama</span>
                  </Link>
                )
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Clean Enterprise Table */}
            <div className="hidden md:block overflow-x-auto rounded-[10px] border border-[#2E2E32] bg-[#111113]">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2E2E32] bg-[#141417] text-[#A1A1A6] font-semibold text-[11px]">
                    <th className="py-3.5 px-4 w-36">Kode Area</th>
                    <th className="py-3.5 px-4">Nama Area</th>
                    <th className="py-3.5 px-4">PIC Area</th>
                    <th className="py-3.5 px-4 text-right w-24">Radius</th>
                    <th className="py-3.5 px-4 text-center w-28">Status</th>
                    {canManage && <th className="py-3.5 px-4 text-center w-28">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2E2E32]/70">
                  {paginatedSites.map((site) => {
                    const isSiteActive = site.isActive !== false;

                    return (
                      <tr key={site.id} className="hover:bg-[#242428]/55 transition-colors">
                        <td className="py-3.5 px-4 align-middle">
                          <span className="inline-block font-mono text-[11px] bg-[#1A1A1D] border border-[#2E2E32] px-2 py-1 rounded-md text-[#F5F5F7]">
                            {site.code || '-'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          <Link
                            to={`/lokasi/detail/${site.id}`}
                            className="font-semibold text-[13px] text-[#F5F5F7] hover:text-[#D4A84B] transition-colors inline-block"
                          >
                            {site.name}
                          </Link>
                          <div className="text-[11px] text-[#A1A1A6] mt-0.5">
                            {site.facilityType || 'Kantor'} / {site.city || 'Indonesia'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-middle">
                          {site.picName || site.picPhone ? (
                            <div className="space-y-0.5">
                              <div className="font-medium text-[#F5F5F7]">
                                {site.picName || 'Tanpa Nama PIC'}
                              </div>
                              {site.picPhone && (
                                <div className="text-[11px] text-[#A1A1A6] font-mono tabular-nums inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-[#D4A84B]" aria-hidden="true" />
                                  <span>{site.picPhone}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#6B6B70]">Belum ditentukan</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-middle text-right font-mono tabular-nums font-semibold text-[#D4A84B]">
                          {site.geofenceRadiusMeters || 100} m
                        </td>

                        <td className="py-3.5 px-4 align-middle text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                              isSiteActive
                                ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                                : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                            }`}
                          >
                            {isSiteActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>

                        {canManage && (
                          <td className="py-3.5 px-4 align-middle text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <Link
                                to={`/lokasi/area/${site.id}/edit`}
                                aria-label={`Edit ${site.name}`}
                                title="Edit Area"
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#242428] hover:bg-[#2E2E32] text-[#D4A84B] border border-[#2E2E32] hover:border-[#D4A84B]/50 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(site)}
                                aria-label={
                                  isSiteActive
                                    ? `Nonaktifkan ${site.name}`
                                    : `Hapus permanen ${site.name}`
                                }
                                title={isSiteActive ? 'Nonaktifkan Area' : 'Hapus Permanen Area'}
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 text-[#FF3B30] border border-[#FF3B30]/25 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-3">
              {paginatedSites.map((site) => {
                const isSiteActive = site.isActive !== false;

                return (
                  <div
                    key={site.id}
                    className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <span className="inline-block font-mono text-[11px] bg-[#1A1A1D] border border-[#2E2E32] px-2 py-0.5 rounded text-[#A1A1A6]">
                          {site.code || '-'}
                        </span>
                        <div>
                          <Link
                            to={`/lokasi/detail/${site.id}`}
                            className="text-sm font-semibold text-[#F5F5F7] hover:text-[#D4A84B] break-words"
                          >
                            {site.name}
                          </Link>
                          <p className="text-[11px] text-[#A1A1A6] mt-0.5">
                            {site.facilityType || 'Kantor'} / {site.city || 'Indonesia'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          isSiteActive
                            ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                            : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                        }`}
                      >
                        {isSiteActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>

                    <div className="text-[#A1A1A6] space-y-0.5">
                      <p className="text-[#F5F5F7] font-medium">
                        PIC: {site.picName || 'Belum ditentukan'}
                      </p>
                      {site.picPhone && (
                        <p className="font-mono tabular-nums text-[11px]">{site.picPhone}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#2E2E32]">
                      <span className="font-mono tabular-nums font-semibold text-[#D4A84B]">
                        Radius {site.geofenceRadiusMeters || 100} m
                      </span>

                      {canManage && (
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/lokasi/area/${site.id}/edit`}
                            aria-label={`Edit ${site.name}`}
                            className="min-h-[44px] px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#D4A84B] font-semibold inline-flex items-center gap-1.5"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(site)}
                            aria-label={
                              isSiteActive
                                ? `Nonaktifkan ${site.name}`
                                : `Hapus permanen ${site.name}`
                            }
                            className="min-h-[44px] px-3 rounded-lg bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] font-semibold inline-flex items-center gap-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSiteActive ? 'Nonaktifkan' : 'Hapus Permanen'}</span>
                          </button>
                        </div>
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
              Menampilkan {totalEntries === 0 ? 0 : (safePage - 1) * pageSize + 1}-
              {Math.min(safePage * pageSize, totalEntries)} dari {totalEntries} area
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
      </div>

      <DeleteAreaConfirmModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={async (deletedSite, permanent) => {
          setSuccessToast(
            permanent
              ? `Area "${deletedSite.name}" berhasil dihapus permanen.`
              : `Area "${deletedSite.name}" berhasil dinonaktifkan.`,
          );
          await onRefresh();
        }}
      />
    </div>
  );
};
