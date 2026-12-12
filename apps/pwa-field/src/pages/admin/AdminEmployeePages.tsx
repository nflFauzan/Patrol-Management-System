import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { RoleDefinition, Site, User } from '@patrol/types';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { useAuth } from '../../context/AuthContext';
import { sitesApi, usersApi } from '../../services/api';
import { EmployeeAvatar } from '../../components/admin/employees/EmployeeAvatar';
import { EmployeeFormView } from '../../components/admin/employees/EmployeeFormView';
import { DeleteEmployeeConfirmModal } from '../../components/admin/employees/DeleteEmployeeConfirmModal';
import { EmployeeIdCardModal } from '../../components/admin/employees/EmployeeIdCardModal';
import { EmployeeApprovalTab } from '../../components/admin/employees/EmployeeApprovalTab';
import {
  canDeleteEmployees,
  canManageEmployees,
  canViewPayroll,
  DIVISION_OPTIONS,
  formatCurrencyId,
  getDivisionMeta,
  getRoleLabel,
  getSecurityRankLabel,
  resolveUserSiteLabels,
} from '../../components/admin/employees/employeeConstants';

const PAGE_SIZE = 12;

export const AdminEmployeesListPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'approval' ? 'approval' : 'list';
  const [tab, setTab] = useState<'list' | 'approval'>(initialTab);

  const [employees, setEmployees] = useState<User[]>([]);
  const [queue, setQueue] = useState<User[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [siteFilter, setSiteFilter] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);

  // Modals
  const [idCardTargets, setIdCardTargets] = useState<User[]>([]);

  const canManage = canManageEmployees(currentUser?.role);
  const canApprove =
    Boolean(currentUser?.permissions?.includes('USER:APPROVE')) || canManage;
  const showPayroll = canViewPayroll(currentUser?.role);

  useEffect(() => {
    const paramTab = searchParams.get('tab') === 'approval' ? 'approval' : 'list';
    setTab(paramTab);
  }, [searchParams]);

  useEffect(() => {
    const stateToast = (location.state as any)?.toast;
    if (stateToast) {
      setToast(stateToast);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, location.search, navigate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [usersRes, sitesRes, queueRes, rolesRes] = await Promise.all([
        usersApi.getAll(),
        sitesApi.getAll(true).catch(() => []),
        usersApi.getApprovalQueue().catch(() => []),
        usersApi.getRoles().catch(() => []),
      ]);
      setEmployees(Array.isArray(usersRes) ? usersRes : []);
      setSites(Array.isArray(sitesRes) ? sitesRes : []);
      setQueue(Array.isArray(queueRes) ? queueRes : []);
      setRoles(Array.isArray(rolesRes) ? rolesRes : []);
    } catch (err: any) {
      setLoadError(
        err?.response?.data?.message || err?.message || 'Gagal memuat data induk karyawan.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const siteLookup = useMemo(() => {
    const map = new Map<string, string>();
    sites.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [sites]);

  const counts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    employees.forEach((e) => {
      if (e.isActive === false) inactive += 1;
      else active += 1;
    });
    return { total: employees.length, active, inactive };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (siteFilter) {
        const hasSite =
          emp.siteId === siteFilter ||
          (Array.isArray(emp.multiSiteIds) && emp.multiSiteIds.includes(siteFilter));
        if (!hasSite) return false;
      }
      if (divisionFilter && String(emp.division || '').toUpperCase() !== divisionFilter) {
        return false;
      }
      const isAct = emp.isActive !== false;
      if (statusFilter === 'active' && !isAct) return false;
      if (statusFilter === 'inactive' && isAct) return false;

      if (q) {
        const hit =
          emp.fullName?.toLowerCase().includes(q) ||
          emp.username?.toLowerCase().includes(q) ||
          emp.email?.toLowerCase().includes(q) ||
          emp.phone?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [employees, siteFilter, divisionFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedEmployees = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEmployees.slice(start, start + PAGE_SIZE);
  }, [filteredEmployees, safePage]);

  const switchTab = (next: 'list' | 'approval') => {
    setTab(next);
    if (next === 'approval') setSearchParams({ tab: 'approval' });
    else setSearchParams({});
  };

  const resetFilters = () => {
    setSearch('');
    setSiteFilter('');
    setDivisionFilter('');
    setStatusFilter('all');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search.trim() || siteFilter || divisionFilter || statusFilter !== 'all',
  );

  return (
    <UnifiedShell title="Data Induk Karyawan">
      <div className="max-w-7xl mx-auto space-y-5 animate-surface-enter">
        {/* Toast feedback */}
        {toast && (
          <div
            role="status"
            className="animate-row-enter rounded-[12px] border border-[#34C759]/35 bg-[#34C759]/10 px-4 py-3 text-xs text-[#F5F5F7] flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Check className="w-4 h-4 text-[#34C759] shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </span>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={() => setToast(null)}
              className="text-[#A1A1A6] hover:text-[#F5F5F7] p-1"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Command Header */}
        <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base sm:text-lg font-semibold text-[#F5F5F7] tracking-tight">
                Direktori Personil &amp; Penempatan
              </h2>
              <div className="inline-flex items-center gap-2 text-xs tabular-nums">
                <span className="px-2.5 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#34C759] font-semibold whitespace-nowrap">
                  {counts.active} Aktif
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#A1A1A6] whitespace-nowrap">
                  {counts.inactive} Nonaktif
                </span>
              </div>
            </div>
            <p className="text-xs text-[#A1A1A6]">
              Kelola profil personil, penempatan multi-area, persetujuan akun baru, dan cetak ID Card.
            </p>
          </div>

          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {tab === 'list' && (() => {
              const printableEmployees =
                statusFilter === 'inactive'
                  ? filteredEmployees
                  : filteredEmployees.filter((e) => e.isActive !== false);
              if (printableEmployees.length === 0) return null;
              return (
                <button
                  type="button"
                  onClick={() => setIdCardTargets(printableEmployees.slice(0, 24))}
                  className="min-h-[44px] px-3 sm:px-4 rounded-[10px] bg-[#111113] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors"
                >
                  <Printer className="w-4 h-4 text-[#D4A84B] shrink-0" aria-hidden="true" />
                  <span>
                    {statusFilter === 'inactive' ? 'Cetak ID Card' : 'Cetak ID Aktif'} (
                    {Math.min(printableEmployees.length, 24)})
                  </span>
                </button>
              );
            })()}

            {canManage && (
              <Link
                to="/karyawan/new"
                className="min-h-[44px] px-3 sm:px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors active:scale-[0.98]"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tambah Karyawan</span>
              </Link>
            )}
          </div>
        </div>

        {/* Segmented Tab Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Mode Tampilan Data Karyawan"
            className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex bg-[#1A1A1D] border border-[#2E2E32] rounded-[12px] p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'list'}
              onClick={() => switchTab('list')}
              className={`min-h-[40px] px-3 sm:px-4 rounded-[9px] text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'list'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">Karyawan ({employees.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'approval'}
              onClick={() => switchTab('approval')}
              className={`min-h-[40px] px-3 sm:px-4 rounded-[9px] text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'approval'
                  ? 'bg-[#D4A84B] text-[#0B0B0D]'
                  : 'text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#242428]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Persetujuan</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                  tab === 'approval'
                    ? 'bg-[#0B0B0D]/15 text-[#0B0B0D]'
                    : queue.length > 0
                      ? 'bg-[#FF3B30] text-white'
                      : 'bg-[#242428] text-[#A1A1A6]'
                }`}
              >
                {queue.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="min-h-[40px] px-3.5 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-medium text-[#A1A1A6] hover:text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Segarkan</span>
          </button>
        </div>

        {/* Error State */}
        {loadError && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#FF3B30]/35 bg-[#FF3B30]/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <span className="text-[#F5F5F7] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#FF3B30]" aria-hidden="true" />
              {loadError}
            </span>
            <button
              type="button"
              onClick={loadData}
              className="min-h-[38px] px-3.5 rounded-lg bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {tab === 'approval' ? (
          <EmployeeApprovalTab
            queue={queue}
            sites={sites}
            roles={roles}
            canViewPayroll={showPayroll}
            canApprove={canApprove}
            onRefresh={loadData}
            onToast={(msg) => setToast(msg)}
          />
        ) : (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-4 relative">
                <Search
                  className="w-4 h-4 text-[#6B6B70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Cari nama, username, email, atau nomor HP"
                  placeholder="Cari nama, @username, atau HP..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] pl-10 pr-3.5 py-2 text-xs text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B]"
                />
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Filter berdasarkan Area"
                  value={siteFilter}
                  onChange={(e) => {
                    setSiteFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#D4A84B]"
                >
                  <option value="">Semua Area ({sites.length})</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <select
                  aria-label="Filter berdasarkan Divisi"
                  value={divisionFilter}
                  onChange={(e) => {
                    setDivisionFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#D4A84B]"
                >
                  <option value="">Semua Divisi</option>
                  {DIVISION_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2 flex gap-2">
                <select
                  aria-label="Filter berdasarkan Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                    setPage(1);
                  }}
                  className="flex-1 min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3 py-2 text-xs text-[#F5F5F7] focus:outline-none focus:border-[#D4A84B]"
                >
                  <option value="all">Semua Status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    aria-label="Reset filter"
                    onClick={resetFilters}
                    className="min-w-[44px] min-h-[44px] rounded-[10px] bg-[#242428] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center justify-center"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Loading Skeleton */}
            {loading ? (
              <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-4 space-y-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className="h-14 rounded-[10px] bg-[#111113] border border-[#2E2E32] animate-skeleton"
                  />
                ))}
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-10 text-center space-y-3">
                <Users className="w-9 h-9 text-[#6B6B70] mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#F5F5F7]">
                    {hasActiveFilters
                      ? 'Tidak Ada Karyawan Cocok dengan Filter'
                      : 'Belum Ada Data Karyawan'}
                  </p>
                  <p className="text-xs text-[#A1A1A6]">
                    {hasActiveFilters
                      ? 'Coba ubah kata kunci pencarian atau reset filter area/divisi.'
                      : 'Mulai tambahkan personil Security, Cleaning, Driver, atau Staf.'}
                  </p>
                </div>
                <div className="pt-1 flex justify-center gap-2">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="min-h-[42px] px-4 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
                    >
                      Reset Filter
                    </button>
                  )}
                  {canManage && (
                    <Link
                      to="/karyawan/new"
                      className="min-h-[42px] px-4 rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Karyawan</span>
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#111113] text-[#A1A1A6] border-b border-[#2E2E32]">
                        <tr>
                          <th className="px-3.5 py-3 font-medium">Karyawan</th>
                          <th className="hidden 2xl:table-cell px-3.5 py-3 font-medium">Username</th>
                          <th className="px-3.5 py-3 font-medium">Divisi &amp; Jabatan</th>
                          <th className="px-3.5 py-3 font-medium">Penempatan Area</th>
                          <th className="px-3.5 py-3 font-medium">Status</th>
                          <th className="px-3.5 py-3 font-medium text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2E2E32]">
                        {paginatedEmployees.map((emp, idx) => {
                          const divMeta = getDivisionMeta(emp.division);
                          const areaLabels = resolveUserSiteLabels(emp, siteLookup);
                          const isAct = emp.isActive !== false;

                          return (
                            <tr
                              key={emp.id}
                              style={{ animationDelay: `${Math.min(idx * 25, 200)}ms` }}
                              className="animate-row-enter hover:bg-[#242428]/60 transition-colors"
                            >
                              <td className="px-3.5 py-3">
                                <Link
                                  to={`/karyawan/${emp.id}`}
                                  className="flex items-center gap-2.5 group"
                                >
                                  <EmployeeAvatar
                                    avatarUrl={emp.avatarUrl}
                                    fullName={emp.fullName}
                                    division={emp.division}
                                    size="md"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[13px] font-semibold text-[#F5F5F7] group-hover:text-[#D4A84B] transition-colors truncate max-w-[180px] xl:max-w-[220px]">
                                      {emp.fullName}
                                    </p>
                                    <p className="text-[11px] text-[#6B6B70] truncate max-w-[180px] 2xl:max-w-[220px]">
                                      <span className="2xl:hidden font-mono text-[#A1A1A6] mr-1.5">
                                        @{emp.username}
                                      </span>
                                      <span>{emp.phone || emp.email || getRoleLabel(emp.role)}</span>
                                    </p>
                                  </div>
                                </Link>
                              </td>
                              <td className="hidden 2xl:table-cell px-3.5 py-3 font-mono text-[#A1A1A6] whitespace-nowrap">
                                @{emp.username}
                              </td>
                              <td className="px-3.5 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${divMeta.badgeClass}`}
                                  >
                                    {divMeta.label}
                                  </span>
                                  {emp.division === 'SECURITY' && emp.securityRank && (
                                    <span className="px-2 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[11px] text-[#D4A84B] whitespace-nowrap">
                                      {getSecurityRankLabel(emp.securityRank)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#6B6B70] mt-1 whitespace-nowrap">
                                  {getRoleLabel(emp.role)}
                                </p>
                              </td>
                              <td className="px-3.5 py-3">
                                {areaLabels.length === 0 ? (
                                  <span className="text-[#6B6B70] whitespace-nowrap">
                                    Belum ditempatkan
                                  </span>
                                ) : (
                                  <div className="flex flex-wrap gap-1 max-w-[200px] xl:max-w-[240px]">
                                    {areaLabels.slice(0, 2).map((name) => (
                                      <span
                                        key={name}
                                        className="px-2 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[11px] text-[#F5F5F7] truncate max-w-[165px]"
                                      >
                                        {name}
                                      </span>
                                    ))}
                                    {areaLabels.length > 2 && (
                                      <span className="px-2 py-0.5 rounded-md bg-[#D4A84B]/12 border border-[#D4A84B]/30 text-[11px] font-semibold text-[#D4A84B] tabular-nums whitespace-nowrap">
                                        +{areaLabels.length - 2} area
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-3.5 py-3 whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold whitespace-nowrap ${
                                    isAct
                                      ? 'bg-[#34C759]/12 text-[#34C759] border-[#34C759]/30'
                                      : 'bg-[#FF3B30]/12 text-[#FF3B30] border-[#FF3B30]/30'
                                  }`}
                                >
                                  {isAct ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td className="px-3.5 py-3 whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Link
                                    to={`/karyawan/${emp.id}`}
                                    aria-label={`Detail ${emp.fullName}`}
                                    className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg bg-[#111113] hover:bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                                    <span>Detail</span>
                                  </Link>
                                  {canManage && (
                                    <Link
                                      to={`/karyawan/edit/${emp.id}`}
                                      aria-label={`Edit ${emp.fullName}`}
                                      className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg bg-[#111113] hover:bg-[#242428] border border-[#2E2E32] text-[#F5F5F7] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-[#A1A1A6]" aria-hidden="true" />
                                      <span>Edit</span>
                                    </Link>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Cetak ID Card ${emp.fullName}`}
                                    onClick={() => setIdCardTargets([emp])}
                                    className="min-w-[36px] min-h-[36px] px-2 rounded-lg bg-[#111113] hover:bg-[#242428] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#D4A84B] inline-flex items-center justify-center transition-colors"
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden space-y-3">
                  {paginatedEmployees.map((emp, idx) => {
                    const divMeta = getDivisionMeta(emp.division);
                    const areaLabels = resolveUserSiteLabels(emp, siteLookup);
                    const isAct = emp.isActive !== false;

                    return (
                      <div
                        key={emp.id}
                        style={{ animationDelay: `${Math.min(idx * 30, 180)}ms` }}
                        className="animate-row-enter rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <EmployeeAvatar
                              avatarUrl={emp.avatarUrl}
                              fullName={emp.fullName}
                              division={emp.division}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#F5F5F7] truncate">
                                {emp.fullName}
                              </p>
                              <p className="text-xs font-mono text-[#A1A1A6] truncate">
                                @{emp.username}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${
                              isAct
                                ? 'bg-[#34C759]/12 text-[#34C759] border-[#34C759]/30'
                                : 'bg-[#FF3B30]/12 text-[#FF3B30] border-[#FF3B30]/30'
                            }`}
                          >
                            {isAct ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-md border font-semibold ${divMeta.badgeClass}`}>
                            {divMeta.label}
                          </span>
                          {emp.division === 'SECURITY' && emp.securityRank && (
                            <span className="px-2 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#D4A84B]">
                              {getSecurityRankLabel(emp.securityRank)}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#A1A1A6]">
                            {getRoleLabel(emp.role)}
                          </span>
                        </div>

                        <div className="text-xs text-[#A1A1A6] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#D4A84B] shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {areaLabels.length > 0 ? areaLabels.join(', ') : 'Belum ditempatkan'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#2E2E32]">
                          <Link
                            to={`/karyawan/${emp.id}`}
                            className="min-h-[44px] rounded-[10px] bg-[#111113] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                            <span>Detail</span>
                          </Link>
                          {canManage ? (
                            <Link
                              to={`/karyawan/edit/${emp.id}`}
                              className="min-h-[44px] rounded-[10px] bg-[#111113] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#A1A1A6]" aria-hidden="true" />
                              <span>Edit</span>
                            </Link>
                          ) : (
                            <span />
                          )}
                          <button
                            type="button"
                            onClick={() => setIdCardTargets([emp])}
                            className="min-h-[44px] rounded-[10px] bg-[#111113] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center justify-center gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                            <span>ID Card</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-2 text-xs text-[#A1A1A6]">
                    <span className="tabular-nums">
                      Halaman {safePage} dari {totalPages} ({filteredEmployees.length} karyawan)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="min-h-[40px] min-w-[40px] px-3 rounded-[10px] bg-[#1A1A1D] border border-[#2E2E32] disabled:opacity-40 inline-flex items-center justify-center"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="min-h-[40px] min-w-[40px] px-3 rounded-[10px] bg-[#1A1A1D] border border-[#2E2E32] disabled:opacity-40 inline-flex items-center justify-center"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <EmployeeIdCardModal
        isOpen={idCardTargets.length > 0}
        users={idCardTargets}
        sites={sites}
        onClose={() => setIdCardTargets([])}
      />
    </UnifiedShell>
  );
};

export const AdminEmployeeCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [loadingSites, setLoadingSites] = useState(true);

  useEffect(() => {
    sitesApi
      .getAll(true)
      .then((res) => setSites(Array.isArray(res) ? res : []))
      .catch(() => setSites([]))
      .finally(() => setLoadingSites(false));
  }, []);

  const handleSubmit = async (payload: Record<string, any>) => {
    const created = await usersApi.create(payload);
    navigate(`/karyawan/${created.id}`, {
      state: { toast: `Karyawan "${created.fullName}" berhasil ditambahkan.` },
    });
  };

  return (
    <UnifiedShell title="Tambah Karyawan">
      {loadingSites ? (
        <div className="flex items-center justify-center py-20 text-[#D4A84B]">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
      ) : (
        <EmployeeFormView
          mode="create"
          sites={sites}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/karyawan')}
        />
      )}
    </UnifiedShell>
  );
};

export const AdminEmployeeEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [employee, setEmployee] = useState<User | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    Promise.all([usersApi.getById(id), sitesApi.getAll(true).catch(() => [])])
      .then(([userRes, sitesRes]) => {
        setEmployee(userRes);
        setSites(Array.isArray(sitesRes) ? sitesRes : []);
      })
      .catch((err) => {
        setError(err?.response?.data?.message || err?.message || 'Gagal memuat profil karyawan.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (payload: Record<string, any>) => {
    if (!id) return;
    const updated = await usersApi.update(id, payload);
    navigate(`/karyawan/${id}`, {
      state: { toast: `Perubahan profil "${updated.fullName}" berhasil disimpan.` },
    });
  };

  return (
    <UnifiedShell title="Edit Karyawan">
      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#D4A84B]">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
      ) : error || !employee ? (
        <div className="max-w-xl mx-auto rounded-[14px] border border-[#FF3B30]/30 bg-[#1A1A1D] p-6 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#FF3B30] mx-auto" aria-hidden="true" />
          <p className="text-sm text-[#F5F5F7] font-semibold">
            {error || 'Data karyawan tidak ditemukan'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/karyawan')}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
          >
            Kembali ke Daftar Karyawan
          </button>
        </div>
      ) : (
        <EmployeeFormView
          mode="edit"
          initialUser={employee}
          sites={sites}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/karyawan/${id}`)}
        />
      )}
    </UnifiedShell>
  );
};

export const AdminEmployeeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentUser } = useAuth();

  const [employee, setEmployee] = useState<User | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const [isIdCardOpen, setIsIdCardOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const toggleDialogRef = useDialogAccessibility(
    confirmToggleOpen,
    () => !togglingStatus && setConfirmToggleOpen(false),
    { disableEscape: togglingStatus },
  );

  const canManage = canManageEmployees(currentUser?.role);
  const canDelete = canDeleteEmployees(currentUser?.role);
  const showPayroll = canViewPayroll(currentUser?.role);

  useEffect(() => {
    const stateToast = (location.state as any)?.toast;
    if (stateToast) {
      setToast(stateToast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [userRes, sitesRes] = await Promise.all([
        usersApi.getById(id),
        sitesApi.getAll(true).catch(() => []),
      ]);
      setEmployee(userRes);
      setSites(Array.isArray(sitesRes) ? sitesRes : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Profil karyawan tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const assignedSites = useMemo(() => {
    if (!employee) return [];
    const ids =
      Array.isArray(employee.multiSiteIds) && employee.multiSiteIds.length > 0
        ? employee.multiSiteIds
        : employee.siteId
          ? [employee.siteId]
          : [];
    return ids.map((sId, idx) => {
      const match = sites.find((s) => s.id === sId);
      return {
        id: sId,
        name: match?.name || employee.siteNames?.[idx] || (idx === 0 ? employee.siteName : undefined) || sId,
        address: match?.city || match?.address || 'Area Operasional',
        isPrimary: idx === 0,
      };
    });
  }, [employee, sites]);

  const handleToggleStatus = async () => {
    if (!employee) return;
    setTogglingStatus(true);
    setError(null);
    try {
      const nextActive = employee.isActive === false;
      const updated = await usersApi.update(employee.id, { isActive: nextActive });
      // Preserve site assignments as defense-in-depth alongside backend reload
      const merged: User = {
        ...updated,
        siteId: updated.siteId ?? employee.siteId,
        siteName: updated.siteName ?? employee.siteName,
        multiSiteIds:
          Array.isArray(updated.multiSiteIds) && updated.multiSiteIds.length > 0
            ? updated.multiSiteIds
            : employee.multiSiteIds,
        siteNames:
          Array.isArray(updated.siteNames) && updated.siteNames.length > 0
            ? updated.siteNames
            : employee.siteNames,
      };
      setEmployee(merged);
      setConfirmToggleOpen(false);
      setToast(
        nextActive
          ? `Akun "${merged.fullName}" berhasil diaktifkan kembali.`
          : `Akun "${merged.fullName}" telah dinonaktifkan.`,
      );
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Gagal mengubah status akun.');
      setConfirmToggleOpen(false);
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <UnifiedShell title="Detail Karyawan">
      <div className="max-w-6xl mx-auto pb-8 space-y-5 animate-surface-enter">
        {toast && (
          <div
            role="status"
            className="animate-row-enter rounded-[12px] border border-[#34C759]/35 bg-[#34C759]/10 px-4 py-3 text-xs text-[#F5F5F7] flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Check className="w-4 h-4 text-[#34C759]" aria-hidden="true" />
              <span>{toast}</span>
            </span>
            <button
              type="button"
              aria-label="Tutup notifikasi"
              onClick={() => setToast(null)}
              className="text-[#A1A1A6] hover:text-[#F5F5F7] p-1"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-[#D4A84B]">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : error || !employee ? (
          <div className="max-w-xl mx-auto rounded-[14px] border border-[#FF3B30]/30 bg-[#1A1A1D] p-6 text-center space-y-4">
            <ShieldAlert className="w-8 h-8 text-[#FF3B30] mx-auto" aria-hidden="true" />
            <p className="text-sm text-[#F5F5F7] font-semibold">
              {error || 'Karyawan tidak ditemukan'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/karyawan')}
              className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
            >
              Kembali ke Daftar Karyawan
            </button>
          </div>
        ) : (
          <>
            {/* Top Navigation & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/karyawan"
                className="min-h-[44px] px-3.5 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Semua Karyawan</span>
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsIdCardOpen(true)}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
                >
                  <Printer className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                  <span>Cetak ID Card</span>
                </button>

                {canManage && (
                  <>
                    <button
                      type="button"
                      disabled={togglingStatus}
                      onClick={() => setConfirmToggleOpen(true)}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-2 transition-colors"
                    >
                      {togglingStatus ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <UserX className="w-4 h-4 text-[#A1A1A6]" aria-hidden="true" />
                      )}
                      <span>{employee.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'}</span>
                    </button>

                    <Link
                      to={`/karyawan/edit/${employee.id}`}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-2 transition-colors"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                      <span>Edit Profil</span>
                    </Link>
                  </>
                )}

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(employee)}
                    className="min-h-[44px] px-3.5 rounded-[10px] bg-[#FF3B30]/12 hover:bg-[#FF3B30]/20 border border-[#FF3B30]/35 text-[#FF3B30] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            {/* Hero Profile Card */}
            <div className="rounded-[16px] border border-[#2E2E32] bg-[#1A1A1D] overflow-hidden">
              <div className="h-1.5 bg-[#D4A84B]" />
              <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <EmployeeAvatar
                  avatarUrl={employee.avatarUrl}
                  fullName={employee.fullName}
                  division={employee.division}
                  size="xl"
                  className="w-24 h-24 rounded-[18px]"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold text-[#F5F5F7] tracking-tight">
                      {employee.fullName}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                        employee.isActive !== false
                          ? 'bg-[#34C759]/12 text-[#34C759] border-[#34C759]/30'
                          : 'bg-[#FF3B30]/12 text-[#FF3B30] border-[#FF3B30]/30'
                      }`}
                    >
                      {employee.isActive !== false ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-md border font-semibold ${
                        getDivisionMeta(employee.division).badgeClass
                      }`}
                    >
                      {getDivisionMeta(employee.division).label}
                    </span>
                    {employee.division === 'SECURITY' && employee.securityRank && (
                      <span className="px-2.5 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#D4A84B] font-medium">
                        {getSecurityRankLabel(employee.securityRank)}
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-md bg-[#111113] border border-[#2E2E32] text-[#F5F5F7]">
                      {getRoleLabel(employee.role)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[#A1A1A6]">
                    <span className="font-mono text-[#F5F5F7]">@{employee.username}</span>
                    {employee.phone && (
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                        {employee.phone}
                      </span>
                    )}
                    {employee.email && (
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                        {employee.email}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Read-Only Profile Sections (Aligned 1:1 with Edit Page) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {showPayroll ? (
                <>
                  <div className="lg:col-span-7 space-y-5">
                    <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                      <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2 border-b border-[#2E2E32] pb-3">
                        <UserIcon className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                        <span>1. Informasi Akun &amp; Kontak</span>
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Nama Lengkap</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {employee.fullName}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Username Login</span>
                          <span className="font-mono font-semibold text-[#F5F5F7] mt-0.5 block">
                            @{employee.username}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Email</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block truncate">
                            {employee.email || 'Belum diisi'}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">No. WhatsApp / HP</span>
                          <span className="font-semibold text-[#F5F5F7] tabular-nums mt-0.5 block">
                            {employee.phone || 'Belum diisi'}
                          </span>
                        </div>
                      </div>
                    </section>

                    <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
                        <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                          <span>2. Divisi &amp; Penempatan Area ({assignedSites.length})</span>
                        </h2>
                        <span className="text-xs text-[#A1A1A6] inline-flex items-center gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                          {employee.workingHoursPerDay || 8} Jam / Hari
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Divisi</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {getDivisionMeta(employee.division).label}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Role Akses</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {getRoleLabel(employee.role)}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Pangkat</span>
                          <span className="font-semibold text-[#D4A84B] mt-0.5 block">
                            {employee.division === 'SECURITY' && employee.securityRank
                              ? getSecurityRankLabel(employee.securityRank)
                              : 'Tidak berlaku'}
                          </span>
                        </div>
                      </div>

                      {assignedSites.length === 0 ? (
                        <p className="text-xs text-[#A1A1A6] py-2">
                          Belum ada area penugasan khusus (akses global atau belum ditempatkan).
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {assignedSites.map((s) => (
                            <Link
                              key={s.id}
                              to={`/lokasi/detail/${s.id}`}
                              className="rounded-[10px] border border-[#2E2E32] bg-[#111113] hover:border-[#D4A84B]/50 p-3.5 flex items-start justify-between gap-2 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F5F5F7] truncate">
                                  {s.name}
                                </p>
                                <p className="text-[11px] text-[#6B6B70] truncate mt-0.5">
                                  {s.address}
                                </p>
                              </div>
                              {s.isPrimary && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D4A84B]/15 border border-[#D4A84B]/35 text-[10px] font-semibold text-[#D4A84B] shrink-0">
                                  Utama
                                </span>
                              )}
                            </Link>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  <div className="lg:col-span-5">
                    <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
                        <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Banknote className="w-4 h-4 text-[#34C759]" aria-hidden="true" />
                          <span>3. Komponen Gaji &amp; Potongan</span>
                        </h2>
                        <span className="text-[11px] text-[#A1A1A6]">Data Sensitif</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        {[
                          { label: 'Gaji Pokok', value: employee.gajiPokok, tone: 'text-[#F5F5F7]' },
                          { label: 'Tunjangan Tetap', value: employee.tunjangan, tone: 'text-[#F5F5F7]' },
                          { label: 'Rate Lembur / Jam', value: employee.lemburPerJam, tone: 'text-[#D4A84B]' },
                          { label: 'Potongan BPJS', value: employee.potonganBpjs, tone: 'text-[#FF3B30]' },
                          { label: 'Potongan Alpa / Hari', value: employee.potonganAlpa, tone: 'text-[#FF3B30]' },
                          {
                            label: 'Potongan Lupa Absen',
                            value: employee.potonganLupaAbsen,
                            tone: 'text-[#FF3B30]',
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3"
                          >
                            <span className="text-[11px] text-[#6B6B70] block">{item.label}</span>
                            <span className={`text-sm font-bold tabular-nums mt-0.5 block ${item.tone}`}>
                              {formatCurrencyId(item.value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </>
              ) : (
                <>
                  <div className="lg:col-span-5">
                    <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                      <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2 border-b border-[#2E2E32] pb-3">
                        <UserIcon className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                        <span>1. Informasi Akun &amp; Kontak</span>
                      </h2>
                      <div className="space-y-3 text-xs">
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Nama Lengkap</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {employee.fullName}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Username Login</span>
                          <span className="font-mono font-semibold text-[#F5F5F7] mt-0.5 block">
                            @{employee.username}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Email</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block truncate">
                            {employee.email || 'Belum diisi'}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">No. WhatsApp / HP</span>
                          <span className="font-semibold text-[#F5F5F7] tabular-nums mt-0.5 block">
                            {employee.phone || 'Belum diisi'}
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>

                  <div className="lg:col-span-7">
                    <section className="rounded-[14px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
                        <h2 className="text-sm font-semibold text-[#F5F5F7] flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                          <span>2. Divisi &amp; Penempatan Area ({assignedSites.length})</span>
                        </h2>
                        <span className="text-xs text-[#A1A1A6] inline-flex items-center gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                          {employee.workingHoursPerDay || 8} Jam / Hari
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Divisi</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {getDivisionMeta(employee.division).label}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Role Akses</span>
                          <span className="font-semibold text-[#F5F5F7] mt-0.5 block">
                            {getRoleLabel(employee.role)}
                          </span>
                        </div>
                        <div className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3">
                          <span className="text-[11px] text-[#6B6B70] block">Pangkat</span>
                          <span className="font-semibold text-[#D4A84B] mt-0.5 block">
                            {employee.division === 'SECURITY' && employee.securityRank
                              ? getSecurityRankLabel(employee.securityRank)
                              : 'Tidak berlaku'}
                          </span>
                        </div>
                      </div>

                      {assignedSites.length === 0 ? (
                        <p className="text-xs text-[#A1A1A6] py-2">
                          Belum ada area penugasan khusus (akses global atau belum ditempatkan).
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {assignedSites.map((s) => (
                            <Link
                              key={s.id}
                              to={`/lokasi/detail/${s.id}`}
                              className="rounded-[10px] border border-[#2E2E32] bg-[#111113] hover:border-[#D4A84B]/50 p-3.5 flex items-start justify-between gap-2 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#F5F5F7] truncate">
                                  {s.name}
                                </p>
                                <p className="text-[11px] text-[#6B6B70] truncate mt-0.5">
                                  {s.address}
                                </p>
                              </div>
                              {s.isPrimary && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D4A84B]/15 border border-[#D4A84B]/35 text-[10px] font-semibold text-[#D4A84B] shrink-0">
                                  Utama
                                </span>
                              )}
                            </Link>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {employee && (
        <>
          {confirmToggleOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-toggle-emp-title"
              className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={(e) => {
                if (e.target === e.currentTarget && !togglingStatus) {
                  setConfirmToggleOpen(false);
                }
              }}
            >
              <div
                ref={toggleDialogRef}
                tabIndex={-1}
                className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[14px] max-w-md w-full overflow-hidden shadow-2xl focus:outline-none"
              >
                <div className="px-5 py-4 bg-[#141417] border-b border-[#2E2E32] flex items-center justify-between">
                  <h3
                    id="confirm-toggle-emp-title"
                    className="text-sm font-semibold text-[#F5F5F7]"
                  >
                    {employee.isActive !== false
                      ? 'Konfirmasi Nonaktifkan Akun'
                      : 'Konfirmasi Aktifkan Kembali Akun'}
                  </h3>
                  <button
                    type="button"
                    aria-label="Tutup modal konfirmasi status karyawan"
                    disabled={togglingStatus}
                    onClick={() => setConfirmToggleOpen(false)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="p-5 space-y-4">
                  <p className="text-xs text-[#A1A1A6] leading-relaxed">
                    {employee.isActive !== false ? (
                      <>
                        Anda akan menonaktifkan akun{' '}
                        <strong className="text-[#F5F5F7]">{employee.fullName}</strong> (@
                        {employee.username}). Personil tidak dapat login, absen, maupun memindai
                        QR patroli, sementara seluruh riwayat penempatan area &amp; laporan tetap
                        tersimpan.
                      </>
                    ) : (
                      <>
                        Anda akan mengaktifkan kembali akun{' '}
                        <strong className="text-[#F5F5F7]">{employee.fullName}</strong> (@
                        {employee.username}) agar dapat kembali login dan menjalankan tugas di
                        area penempatannya.
                      </>
                    )}
                  </p>
                  <div className="flex justify-end gap-2 pt-2 border-t border-[#2E2E32]">
                    <button
                      type="button"
                      disabled={togglingStatus}
                      onClick={() => setConfirmToggleOpen(false)}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      data-autofocus="true"
                      disabled={togglingStatus}
                      onClick={handleToggleStatus}
                      className={`min-h-[44px] px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 ${
                        employee.isActive !== false
                          ? 'bg-[#FF3B30] hover:bg-[#E0352B] text-white'
                          : 'bg-[#34C759] hover:bg-[#2DB24E] text-[#0B0B0D]'
                      }`}
                    >
                      {togglingStatus && (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      )}
                      <span>
                        {employee.isActive !== false ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <EmployeeIdCardModal
            isOpen={isIdCardOpen}
            users={[employee]}
            sites={sites}
            onClose={() => setIsIdCardOpen(false)}
          />
          <DeleteEmployeeConfirmModal
            target={deleteTarget}
            onClose={() => setDeleteTarget(null)}
            onDeactivateInstead={async (target) => {
              const updated = await usersApi.update(target.id, { isActive: false });
              setEmployee({
                ...updated,
                siteId: updated.siteId ?? employee.siteId,
                siteName: updated.siteName ?? employee.siteName,
                multiSiteIds:
                  Array.isArray(updated.multiSiteIds) && updated.multiSiteIds.length > 0
                    ? updated.multiSiteIds
                    : employee.multiSiteIds,
                siteNames:
                  Array.isArray(updated.siteNames) && updated.siteNames.length > 0
                    ? updated.siteNames
                    : employee.siteNames,
              });
              setToast(`Akun "${updated.fullName}" berhasil dinonaktifkan.`);
            }}
            onDeleted={(_target, msg) => {
              navigate('/karyawan', { state: { toast: msg } });
            }}
          />
        </>
      )}
    </UnifiedShell>
  );
};
