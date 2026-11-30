'use client';

import React, { useState, useMemo } from 'react';
import {
  Upload,
  Printer,
  Trash2,
  Pencil,
  AlertTriangle,
  Check,
  X,
  MapPin,
  LayoutGrid,
  List,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Eye,
  Phone,
} from 'lucide-react';
import { useData, UserItem } from '../lib/DataContext';
import { SurfaceCard } from './ui/SurfaceCard';
import { SkeuomorphicButton } from './ui/SkeuomorphicButton';
import { InsetInput } from './ui/InsetInput';
import { StatusBadge } from './ui/StatusBadge';
import { PersonilAvatar } from './personil/PersonilAvatar';
import { PersonilFormModal } from './personil/PersonilFormModal';
import { PersonilDetailModal } from './personil/PersonilDetailModal';

function getDivisionBadge(user: UserItem): { label: string; className: string } {
  if (user.role === 'ADMIN_AREA') {
    return { label: 'Admin Area', className: 'bg-violet-50 text-violet-700 border-violet-200' };
  }
  switch (user.division) {
    case 'CLEANING':
      return { label: 'Cleaning Service', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'DRIVER':
      return { label: 'Driver Logistik', className: 'bg-amber-50 text-amber-700 border-amber-200' };
    case 'STAFF':
      return { label: 'Staf Kantor', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    default:
      return { label: 'Security', className: 'bg-sky-50 text-sky-700 border-sky-200' };
  }
}

export const PersonilManagementView: React.FC = () => {
  const {
    sites,
    users,
    addUser,
    updateUser,
    verifyAndDeleteUser,
    setBulkImportType,
    setPrintIdCardTarget,
  } = useData();

  // Filters & Pagination
  const [filterLokasi, setFilterLokasi] = useState('');
  const [filterPosisi, setFilterPosisi] = useState('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | 'aktif' | 'nonaktif'>('semua');
  const [filterNama, setFilterNama] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'TABLE' | 'CARD'>('TABLE');

  // Modals state
  const [isTambahModalOpen, setIsTambahModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<UserItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleCreatePersonil = async (newUser: UserItem) => {
    const saved = await addUser(newUser);
    setIsTambahModalOpen(false);
    setToastMessage(`Data personel "${saved.fullName}" berhasil disimpan.`);
  };

  const handleUpdatePersonil = async (updatedUser: UserItem) => {
    const saved = await updateUser(updatedUser);
    setEditTarget(null);
    setToastMessage(`Perubahan data personel "${saved.fullName}" berhasil disimpan.`);
  };

  const handleConfirmHapus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setDeleteError('Password Admin wajib diisi!');
      return;
    }
    if (!deleteTarget) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await verifyAndDeleteUser(deleteTarget.id, adminPassword);
      setToastMessage(res.message || `Data personel "${deleteTarget.fullName}" berhasil dihapus.`);
      setDeleteTarget(null);
      setAdminPassword('');
    } catch (err: any) {
      setDeleteError(err.message || 'Password verifikasi admin salah.');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchLokasi = filterLokasi
        ? u.siteName?.toLowerCase() === filterLokasi.toLowerCase()
        : true;

      const matchPosisi =
        filterPosisi === 'semua'
          ? true
          : filterPosisi === 'Admin Area'
            ? u.role === 'ADMIN_AREA'
            : filterPosisi === 'Security'
              ? u.division === 'SECURITY' && u.role !== 'ADMIN_AREA'
              : filterPosisi === 'Cleaning Service'
                ? u.division === 'CLEANING'
                : filterPosisi === 'Driver'
                  ? u.division === 'DRIVER'
                  : filterPosisi === 'Staf'
                    ? u.division === 'STAFF'
                    : true;

      const userActive = u.isActive !== false;
      const matchStatus =
        filterStatus === 'semua'
          ? true
          : filterStatus === 'aktif'
            ? userActive
            : !userActive;

      const q = filterNama.trim().toLowerCase();
      const matchNama = q
        ? u.fullName?.toLowerCase().includes(q) ||
          u.username?.toLowerCase().includes(q) ||
          u.nik?.toLowerCase().includes(q)
        : true;

      return matchLokasi && matchPosisi && matchStatus && matchNama;
    });
  }, [users, filterLokasi, filterPosisi, filterStatus, filterNama]);

  const totalEntries = filteredUsers.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, safePage, pageSize]);

  return (
    <div className="w-full space-y-4 font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs flex justify-between items-center shadow-sm animate-in fade-in">
          <span className="font-semibold flex items-center space-x-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{toastMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP CONTROLS & FILTER BAR */}
      <SurfaceCard variant="elevated" padding="md" className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Data Induk Personil & Finansial
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola profil, foto, penempatan site, gaji, dan cetak ID Card petugas operasional
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <div className="w-48 sm:w-56">
              <InsetInput
                type="text"
                placeholder="Cari nama, username, NIK..."
                icon={Search}
                value={filterNama}
                onChange={(e) => {
                  setFilterNama(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            <div className="relative">
              <select
                value={filterLokasi}
                onChange={(e) => {
                  setFilterLokasi(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter Area"
                className="appearance-none bg-slate-50 hover:bg-white text-slate-700 text-xs font-semibold pl-3 pr-8 py-2 rounded-xl border border-slate-200/90 shadow-2xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="">Semua Area</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
            </div>

            <div className="relative">
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as 'semua' | 'aktif' | 'nonaktif');
                  setCurrentPage(1);
                }}
                aria-label="Filter Status"
                className="appearance-none bg-slate-50 hover:bg-white text-slate-700 text-xs font-semibold pl-3 pr-8 py-2 rounded-xl border border-slate-200/90 shadow-2xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="semua">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
            </div>

            <SkeuomorphicButton
              variant="primary"
              size="md"
              icon={Plus}
              onClick={() => setIsTambahModalOpen(true)}
            >
              Tambah Personel
            </SkeuomorphicButton>

            <div className="bg-slate-100 p-0.5 rounded-xl flex items-center text-xs font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('TABLE')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'TABLE'
                    ? 'bg-white text-slate-900 shadow-skeuo-button-secondary font-bold'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
                title="Tampilan Tabel"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('CARD')}
                className={`p-1.5 rounded-lg transition ${
                  viewMode === 'CARD'
                    ? 'bg-white text-slate-900 shadow-skeuo-button-secondary font-bold'
                    : 'text-slate-400 hover:text-slate-700'
                }`}
                title="Tampilan Kartu"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Secondary Utility Strip */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1 text-xs">
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-slate-500 font-medium">Divisi:</span>
            <div className="bg-slate-100 p-0.5 rounded-xl flex items-center flex-wrap text-xs font-semibold">
              {(
                ['semua', 'Security', 'Cleaning Service', 'Driver', 'Staf', 'Admin Area'] as const
              ).map((div) => (
                <button
                  key={div}
                  type="button"
                  onClick={() => {
                    setFilterPosisi(div);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    filterPosisi === div
                      ? 'bg-white text-slate-900 shadow-2xs font-bold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {div === 'semua' ? 'Semua' : div}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <SkeuomorphicButton
              variant="secondary"
              size="sm"
              icon={Upload}
              onClick={() => setBulkImportType('PERSONIL')}
            >
              Import Excel
            </SkeuomorphicButton>
          </div>
        </div>
      </SurfaceCard>

      {/* VIEW MODE 1: TABLE */}
      {viewMode === 'TABLE' ? (
        <SurfaceCard variant="elevated" padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-slate-500 font-bold border-b border-slate-200">
                  <th className="py-3 px-4 text-center uppercase tracking-wider w-16">Foto</th>
                  <th className="py-3 px-4 uppercase tracking-wider">Personil</th>
                  <th className="py-3 px-4 uppercase tracking-wider">Divisi & Jabatan</th>
                  <th className="py-3 px-4 uppercase tracking-wider">Area Penempatan</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider w-24">Status</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider w-36">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 italic">
                      Tidak ada data personel yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedList.map((u) => {
                    const divBadge = getDivisionBadge(u);
                    const userActive = u.isActive !== false;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 transition-colors duration-100">
                        <td className="py-3 px-4 text-center">
                          <div className="flex justify-center">
                            <PersonilAvatar
                              photoUrl={u.photoUrl}
                              fullName={u.fullName}
                              division={u.division}
                              size="sm"
                            />
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(u)}
                            className="font-bold text-slate-900 hover:text-sky-700 text-left transition"
                          >
                            {u.fullName}
                          </button>
                          <div className="text-[11px] text-slate-500 flex items-center flex-wrap gap-x-2 mt-0.5">
                            <span className="font-mono">@{u.username}</span>
                            {u.phone && (
                              <span className="inline-flex items-center space-x-0.5 text-slate-400">
                                <Phone className="w-2.5 h-2.5" />
                                <span>{u.phone}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${divBadge.className}`}
                            >
                              {divBadge.label}
                            </span>
                            {u.division === 'SECURITY' && u.role !== 'ADMIN_AREA' && (
                              <span className="text-[11px] font-medium text-slate-500">
                                {u.securityRank || 'ANGGOTA'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 font-medium text-slate-700">
                          {u.siteName || '-'}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <StatusBadge
                            variant={userActive ? 'success' : 'danger'}
                            label={userActive ? 'Aktif' : 'Nonaktif'}
                          />
                        </td>

                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => setDetailTarget(u)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 shadow-2xs transition"
                              title="Lihat Detail"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintIdCardTarget(u)}
                              className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 shadow-2xs transition"
                              title="Cetak ID Card"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditTarget(u)}
                              className="p-1.5 text-sky-600 hover:text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg border border-sky-200 shadow-2xs transition"
                              title="Edit Personel"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(u);
                                setAdminPassword('');
                                setDeleteError(null);
                              }}
                              className="p-1.5 text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 shadow-2xs transition"
                              title="Hapus Personel"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 p-4 border-t border-slate-100">
            <div className="flex items-center space-x-3">
              <span>
                Menampilkan {totalEntries === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, totalEntries)} dari {totalEntries} data
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                aria-label="Jumlah baris"
                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700"
              >
                <option value={8}>8 / hal</option>
                <option value={10}>10 / hal</option>
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
              </select>
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition shadow-2xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                <button
                  key={pg}
                  type="button"
                  onClick={() => setCurrentPage(pg)}
                  className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition ${
                    safePage === pg
                      ? 'bg-sky-600 text-white shadow-skeuo-button-primary'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 shadow-2xs'
                  }`}
                >
                  {pg}
                </button>
              ))}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition shadow-2xs"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </SurfaceCard>
      ) : (
        /* VIEW MODE 2: CARD GRID */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {paginatedList.map((u) => {
            const divBadge = getDivisionBadge(u);
            const userActive = u.isActive !== false;
            return (
              <SurfaceCard
                key={u.id}
                variant="elevated"
                padding="md"
                className="flex flex-col justify-between hover:-translate-y-0.5 transition-transform duration-150"
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <PersonilAvatar
                      photoUrl={u.photoUrl}
                      fullName={u.fullName}
                      division={u.division}
                      size="md"
                    />
                    <StatusBadge
                      variant={userActive ? 'success' : 'danger'}
                      label={userActive ? 'Aktif' : 'Nonaktif'}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setDetailTarget(u)}
                    className="font-bold text-slate-900 hover:text-sky-700 text-sm truncate block text-left w-full"
                  >
                    {u.fullName}
                  </button>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-semibold border ${divBadge.className}`}
                    >
                      {divBadge.label}
                    </span>
                    {u.division === 'SECURITY' && u.role !== 'ADMIN_AREA' && (
                      <span className="text-[11px] text-slate-500">{u.securityRank}</span>
                    )}
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                    <div className="flex items-center space-x-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{u.siteName || '-'}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">@{u.username}</div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => setDetailTarget(u)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition"
                      title="Detail"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintIdCardTarget(u)}
                      className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition"
                      title="Cetak ID Card"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => setEditTarget(u)}
                      className="p-1.5 text-sky-600 hover:text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg border border-sky-200 transition"
                      title="Edit"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(u);
                        setAdminPassword('');
                        setDeleteError(null);
                      }}
                      className="p-1.5 text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition"
                      title="Hapus"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      {/* UNIFIED MODAL: TAMBAH PERSONEL */}
      <PersonilFormModal
        mode="create"
        isOpen={isTambahModalOpen}
        sites={sites}
        existingUsersCount={users.length}
        onClose={() => setIsTambahModalOpen(false)}
        onSubmit={handleCreatePersonil}
      />

      {/* UNIFIED MODAL: EDIT PERSONEL */}
      <PersonilFormModal
        mode="edit"
        isOpen={Boolean(editTarget)}
        initialUser={editTarget}
        sites={sites}
        existingUsersCount={users.length}
        onClose={() => setEditTarget(null)}
        onSubmit={handleUpdatePersonil}
      />

      {/* MODAL DETAIL PERSONEL */}
      <PersonilDetailModal
        user={detailTarget}
        onClose={() => setDetailTarget(null)}
        onEdit={(u) => setEditTarget(u)}
        onPrintIdCard={(u) => setPrintIdCardTarget(u)}
      />

      {/* MODAL KONFIRMASI HAPUS PERSONEL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
            <div className="bg-rose-600 text-white px-5 py-3.5 flex items-center justify-between">
              <h5 className="font-bold text-sm flex items-center space-x-2">
                <Trash2 className="w-4 h-4" />
                <span>Konfirmasi Hapus Personel</span>
              </h5>
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setAdminPassword('');
                  setDeleteError(null);
                }}
                className="text-white hover:opacity-80 font-bold text-lg"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleConfirmHapus} className="p-5 space-y-4">
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-xl text-xs space-y-2">
                <p className="font-bold uppercase flex items-center space-x-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Peringatan Penghapusan</span>
                </p>
                <p>
                  Anda akan menghapus data petugas{' '}
                  <strong className="text-rose-900 font-extrabold">
                    {deleteTarget.fullName} (@{deleteTarget.username})
                  </strong>{' '}
                  secara permanen.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Verifikasi Password Admin
                </label>
                <InsetInput
                  type="password"
                  required
                  placeholder="Masukkan password admin"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    setDeleteError(null);
                  }}
                />
                {deleteError && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-1">{deleteError}</p>
                )}
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <SkeuomorphicButton
                  variant="secondary"
                  size="md"
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                >
                  Batal
                </SkeuomorphicButton>
                <SkeuomorphicButton
                  variant="danger"
                  size="md"
                  type="submit"
                  disabled={isDeleting}
                >
                  {isDeleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
                </SkeuomorphicButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
