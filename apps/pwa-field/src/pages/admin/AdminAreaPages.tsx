import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { CheckpointMasterItem, Site, SiteDetailResponse, SiteRoleOption } from '@patrol/types';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { AreaFormView } from '../../components/admin/AreaFormView';
import { AreaLeafletMap } from '../../components/admin/AreaLeafletMap';
import { DeleteAreaConfirmModal } from '../../components/admin/DeleteAreaConfirmModal';
import { CheckpointFormModal } from '../../components/admin/CheckpointFormModal';
import { DeleteCheckpointConfirmModal } from '../../components/admin/DeleteCheckpointConfirmModal';
import { PrintCheckpointQrModal } from '../../components/admin/PrintCheckpointQrModal';
import { BatchPrintCheckpointQrModal } from '../../components/admin/BatchPrintCheckpointQrModal';
import { useAuth } from '../../context/AuthContext';
import { sitesApi } from '../../services/api';
import { CHECKPOINT_CATEGORY_OPTIONS, getCategoryMeta } from '../../utils/checkpointQr';
import {
  ArrowLeft,
  Building2,
  Check,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Printer,
  QrCode,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';

const SITE_MANAGER_ROLES = new Set(['ADMIN_SUPER', 'ADMIN_AREA', 'OPS_MANAGER', 'SUPER_ADMIN']);
const CHECKPOINT_MANAGER_ROLES = new Set([
  'ADMIN_SUPER',
  'ADMIN_AREA',
  'OPS_MANAGER',
  'SITE_SUPERVISOR',
  'SUPER_ADMIN',
]);

const ROLE_LABELS_FALLBACK: Record<string, string> = {
  SECURITY_OFFICER: 'Security Officer',
  CLEANER: 'Cleaning Service',
  DRIVER: 'Driver Logistik',
  STAFF: 'Staff Operasional',
  SITE_SUPERVISOR: 'Supervisor / Danru',
  ADMIN_AREA: 'Admin Area',
  OPS_MANAGER: 'Ops Manager',
  HRD_PAYROLL: 'HRD & Payroll',
  ADMIN_SUPER: 'Super Admin',
};

export const AdminAreaCreatePage: React.FC = () => {
  const navigate = useNavigate();

  const handleSubmit = async (payload: Partial<Site>) => {
    const created = await sitesApi.create(payload);
    navigate('/lokasi', {
      state: { toast: `Area "${created.name || payload.name}" berhasil disimpan.` },
    });
  };

  return (
    <UnifiedShell title="Tambah Area / Site">
      <AreaFormView
        mode="create"
        onSubmit={handleSubmit}
        onCancel={() => navigate('/lokasi')}
      />
    </UnifiedShell>
  );
};

export const AdminAreaEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [site, setSite] = useState<Site | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    sitesApi
      .getById(id)
      .then((res) => setSite(res))
      .catch((err) =>
        setError(err?.response?.data?.message || err?.message || 'Gagal memuat data area.'),
      )
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (payload: Partial<Site>) => {
    if (!id) return;
    const updated = await sitesApi.update(id, payload);
    navigate(`/lokasi/detail/${id}`, {
      state: { toast: `Perubahan area "${updated.name || payload.name}" berhasil disimpan.` },
    });
  };

  return (
    <UnifiedShell title="Edit Area / Site">
      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#D4A84B]">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
      ) : error || !site ? (
        <div className="max-w-xl mx-auto rounded-[12px] border border-[#FF3B30]/30 bg-[#1A1A1D] p-6 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#FF3B30] mx-auto" />
          <p className="text-sm text-[#F5F5F7] font-semibold">{error || 'Area tidak ditemukan'}</p>
          <button
            type="button"
            onClick={() => navigate('/lokasi')}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7]"
          >
            Kembali ke Daftar Area
          </button>
        </div>
      ) : (
        <AreaFormView
          mode="edit"
          initialSite={site}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/lokasi/detail/${id}`)}
        />
      )}
    </UnifiedShell>
  );
};

export const AdminAreaDetailPage: React.FC = () => {
  const { siteId, id } = useParams<{ siteId?: string; id?: string }>();
  const resolvedSiteId = siteId || id;
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [detail, setDetail] = useState<SiteDetailResponse | null>(null);
  const [roleOptions, setRoleOptions] = useState<SiteRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resourceTab, setResourceTab] = useState<'checkpoints' | 'personnel'>('checkpoints');
  const [checkpointCategoryFilter, setCheckpointCategoryFilter] = useState<string>('');
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [cpFormState, setCpFormState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    checkpoint: CheckpointMasterItem | null;
  }>({ isOpen: false, mode: 'create', checkpoint: null });
  const [cpDeleteTarget, setCpDeleteTarget] = useState<CheckpointMasterItem | null>(null);
  const [cpPrintTarget, setCpPrintTarget] = useState<CheckpointMasterItem | null>(null);
  const [isBatchPrintOpen, setIsBatchPrintOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const canManage = Boolean(user?.role && SITE_MANAGER_ROLES.has(user.role));
  const canManageCheckpoints = Boolean(user?.role && CHECKPOINT_MANAGER_ROLES.has(user.role));

  useEffect(() => {
    const stateToast = (location.state as any)?.toast;
    if (stateToast) {
      setToast(stateToast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const loadDetail = useCallback(async () => {
    if (!resolvedSiteId) return;
    setLoading(true);
    setError(null);
    try {
      const [detailRes, rolesRes] = await Promise.all([
        sitesApi.getDetail(resolvedSiteId),
        sitesApi.getShiftRoles().catch(() => []),
      ]);
      setDetail(detailRes);
      setRoleOptions(Array.isArray(rolesRes) ? rolesRes : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Gagal memuat detail area.');
    } finally {
      setLoading(false);
    }
  }, [resolvedSiteId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const roleNameMap = useMemo(() => {
    const map: Record<string, string> = { ...ROLE_LABELS_FALLBACK };
    roleOptions.forEach((r) => {
      if (r.code) map[r.code] = r.name;
    });
    return map;
  }, [roleOptions]);

  const site = detail?.site;
  const rawCheckpoints = detail?.checkpoints || [];
  const personnel = detail?.personnel || [];
  const shifts = site?.shifts || [];

  const checkpoints: CheckpointMasterItem[] = useMemo(() => {
    if (!site) return [];
    return rawCheckpoints.map((cp) => ({
      id: cp.id,
      siteId: cp.siteId || site.id,
      siteName: site.name,
      qrCodeToken: cp.qrCodeToken || cp.id,
      category: cp.category || 'Security',
      name: cp.name,
      locationDetail: cp.locationDetail || null,
      taskDescription: cp.taskDescription || null,
      assetType: cp.assetType || 'General Asset',
      latitude: site.latitude,
      longitude: site.longitude,
      allowedDistanceMeters: site.geofenceRadiusMeters,
      isActive: cp.isActive !== false,
      createdAt: site.createdAt,
      updatedAt: site.updatedAt,
    }));
  }, [rawCheckpoints, site]);

  const filteredCheckpoints = useMemo(() => {
    if (!checkpointCategoryFilter) return checkpoints;
    return checkpoints.filter(
      (cp) => getCategoryMeta(cp.category).value === checkpointCategoryFilter,
    );
  }, [checkpoints, checkpointCategoryFilter]);

  const whatsappHref = useMemo(() => {
    const digits = (site?.picPhone || '').replace(/\D/g, '');
    if (!digits) return null;
    const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}`;
  }, [site?.picPhone]);

  return (
    <UnifiedShell title={site ? `Detail Area: ${site.name}` : 'Detail Area'}>
      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#D4A84B]">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
      ) : error || !site ? (
        <div className="max-w-xl mx-auto rounded-[12px] border border-[#FF3B30]/30 bg-[#1A1A1D] p-6 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-[#FF3B30] mx-auto" />
          <p className="text-sm text-[#F5F5F7] font-semibold">{error || 'Area tidak ditemukan'}</p>
          <Link
            to="/lokasi"
            className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Daftar Area</span>
          </Link>
        </div>
      ) : (
        <div className="animate-surface-enter max-w-6xl mx-auto space-y-5">
          {toast && (
            <div
              role="status"
              className="bg-[#34C759]/10 border border-[#34C759]/30 text-[#34C759] px-4 py-3 rounded-[10px] text-xs flex justify-between items-center gap-3"
            >
              <span className="font-medium flex items-center gap-2 text-[#F5F5F7]">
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

          {/* Header Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#2E2E32]">
            <div className="space-y-1.5 min-w-0">
              <nav aria-label="Breadcrumb" className="text-xs text-[#A1A1A6] flex items-center gap-1.5">
                <Link to="/lokasi" className="hover:text-[#D4A84B] transition-colors">
                  Lokasi &amp; Area
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-[#F5F5F7]">Detail Area</span>
              </nav>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-semibold text-[#F5F5F7] break-words">{site.name}</h2>
                <span className="font-mono text-xs bg-[#1A1A1D] border border-[#2E2E32] px-2.5 py-0.5 rounded-md text-[#F5F5F7]">
                  {site.code}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                    site.isActive !== false
                      ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                      : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                  }`}
                >
                  {site.isActive !== false ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/lokasi"
                className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Daftar Area</span>
              </Link>

              {canManage && (
                <>
                  <Link
                    to={`/lokasi/area/${site.id}/edit`}
                    className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                    <span>Edit Area</span>
                  </Link>
                  {site.isActive !== false ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(site)}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 border border-[#FF3B30]/30 text-[#FF3B30] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Nonaktifkan</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await sitesApi.update(site.id, { isActive: true });
                            setToast(`Area "${site.name}" berhasil diaktifkan kembali.`);
                            await loadDetail();
                          } catch (err: any) {
                            setError(
                              err?.response?.data?.message ||
                                'Gagal mengaktifkan kembali area.',
                            );
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-[10px] bg-[#34C759]/15 hover:bg-[#34C759]/25 border border-[#34C759]/35 text-[#34C759] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        <span>Aktifkan Kembali</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(site)}
                        className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 border border-[#FF3B30]/30 text-[#FF3B30] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        <span>Hapus Permanen</span>
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Info + Map Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-5">
              <section className="rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                <div className="flex items-center gap-2.5 border-b border-[#2E2E32] pb-3">
                  <Building2 className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[#F5F5F7]">Profil Lokasi &amp; PIC</h2>
                </div>

                <dl className="space-y-3 text-xs">
                  <div>
                    <dt className="text-[#A1A1A6]">Tipe Fasilitas &amp; Kota</dt>
                    <dd className="text-[#F5F5F7] font-medium mt-0.5">
                      {site.facilityType || 'Kantor'} / {site.city || 'Indonesia'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#A1A1A6]">Alamat Lengkap</dt>
                    <dd className="text-[#F5F5F7] mt-0.5 leading-relaxed">{site.address || '-'}</dd>
                  </div>
                  {site.description && (
                    <div>
                      <dt className="text-[#A1A1A6]">Deskripsi</dt>
                      <dd className="text-[#F5F5F7] mt-0.5">{site.description}</dd>
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#2E2E32]">
                    <dt className="text-[#A1A1A6]">Penanggung Jawab (PIC)</dt>
                    <dd className="text-[#F5F5F7] font-semibold mt-0.5">
                      {site.picName || 'Belum ditentukan'}
                    </dd>
                    {site.picPhone && (
                      <dd className="mt-2 flex flex-wrap items-center gap-2">
                        <a
                          href={`tel:${site.picPhone}`}
                          className="min-h-[36px] px-3 rounded-lg bg-[#111113] border border-[#2E2E32] hover:border-[#D4A84B]/50 text-[#F5F5F7] font-mono tabular-nums inline-flex items-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                          <span>{site.picPhone}</span>
                        </a>
                        {whatsappHref && (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[36px] px-3 rounded-lg bg-[#34C759]/10 border border-[#34C759]/30 text-[#34C759] font-medium inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </dd>
                    )}
                  </div>
                </dl>
              </section>

              {/* Active Shifts */}
              <section className="rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#2E2E32] pb-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-[#F5F5F7]">
                      Jadwal Shift Operasional ({shifts.length})
                    </h2>
                  </div>
                </div>

                {shifts.length === 0 ? (
                  <p className="text-xs text-[#A1A1A6]">Belum ada konfigurasi shift dinamis.</p>
                ) : (
                  <div className="space-y-2.5">
                    {shifts.map((s, idx) => (
                      <div
                        key={s.id || idx}
                        className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#F5F5F7]">{s.name}</span>
                          <span className="font-mono tabular-nums text-[#D4A84B] font-semibold">
                            {String(s.startTime).slice(0, 5)} - {String(s.endTime).slice(0, 5)}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {!s.targetRoles || s.targetRoles.length === 0 ? (
                            <span className="px-2 py-0.5 rounded bg-[#242428] border border-[#2E2E32] text-[11px] text-[#A1A1A6]">
                              Semua Role
                            </span>
                          ) : (
                            s.targetRoles.map((rc) => (
                              <span
                                key={rc}
                                className="px-2 py-0.5 rounded bg-[#D4A84B]/10 border border-[#D4A84B]/30 text-[11px] text-[#D4A84B]"
                              >
                                {roleNameMap[rc] || rc}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right: Geofence Map + Resources */}
            <div className="lg:col-span-7 space-y-5">
              <section className="rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#2E2E32] pb-3">
                  <div className="flex items-center gap-2.5">
                    <MapPin className="w-4 h-4 text-[#D4A84B]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-[#F5F5F7]">Peta Geofence Area</h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-[#D4A84B] font-semibold">
                    Radius {site.geofenceRadiusMeters || 100} m
                  </span>
                </div>

                <AreaLeafletMap
                  readOnly
                  mode="view"
                  latitude={site.latitude}
                  longitude={site.longitude}
                  areaName={site.name}
                  geofenceRadius={site.geofenceRadiusMeters}
                />
              </section>

              {/* Checkpoints & Personnel Resources */}
              <section className="rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E32] pb-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setResourceTab('checkpoints')}
                      className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        resourceTab === 'checkpoints'
                          ? 'bg-[#D4A84B] text-[#0B0B0D]'
                          : 'bg-[#111113] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7]'
                      }`}
                    >
                      <QrCode className="w-4 h-4" aria-hidden="true" />
                      <span>Pos Checkpoint QR ({checkpoints.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setResourceTab('personnel')}
                      className={`min-h-[40px] px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        resourceTab === 'personnel'
                          ? 'bg-[#D4A84B] text-[#0B0B0D]'
                          : 'bg-[#111113] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7]'
                      }`}
                    >
                      <Users className="w-4 h-4" aria-hidden="true" />
                      <span>Personil Bertugas ({personnel.length})</span>
                    </button>
                  </div>

                  {resourceTab === 'checkpoints' && checkpoints.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {filteredCheckpoints.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsBatchPrintOpen(true)}
                          className="min-h-[44px] px-3.5 rounded-[10px] bg-[#111113] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                          <span>Cetak QR A4</span>
                        </button>
                      )}
                      {canManageCheckpoints && (
                        <button
                          type="button"
                          onClick={() =>
                            setCpFormState({ isOpen: true, mode: 'create', checkpoint: null })
                          }
                          className="min-h-[44px] px-3.5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <span>+ Tambah Checkpoint di Area Ini</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {resourceTab === 'checkpoints' ? (
                  <div className="space-y-3">
                    {checkpoints.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5 bg-[#111113] border border-[#2E2E32] rounded-[10px] p-1">
                          <button
                            type="button"
                            onClick={() => setCheckpointCategoryFilter('')}
                            className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                              checkpointCategoryFilter === ''
                                ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                                : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                            }`}
                          >
                            Semua ({checkpoints.length})
                          </button>
                          {CHECKPOINT_CATEGORY_OPTIONS.map((opt) => {
                            const count = checkpoints.filter(
                              (c) => getCategoryMeta(c.category).value === opt.value,
                            ).length;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setCheckpointCategoryFilter(opt.value)}
                                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium transition-colors tabular-nums ${
                                  checkpointCategoryFilter === opt.value
                                    ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                                    : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                                }`}
                              >
                                {opt.shortLabel} ({count})
                              </button>
                            );
                          })}
                        </div>
                        <Link
                          to={`/lokasi/checkpoint?siteId=${site.id}`}
                          className="text-[11px] font-medium text-[#D4A84B] hover:underline"
                        >
                          Kelola di Halaman Checkpoint QR
                        </Link>
                      </div>
                    )}

                    {filteredCheckpoints.length === 0 ? (
                      <div className="py-8 text-center space-y-2.5 rounded-[10px] bg-[#111113] border border-[#2E2E32] px-4">
                        <p className="text-xs font-medium text-[#F5F5F7]">
                          {checkpoints.length === 0
                            ? 'Belum ada pos checkpoint QR pada area ini.'
                            : 'Tidak ada checkpoint untuk divisi yang dipilih.'}
                        </p>
                        {checkpoints.length === 0 && canManageCheckpoints && (
                          <button
                            type="button"
                            onClick={() =>
                              setCpFormState({ isOpen: true, mode: 'create', checkpoint: null })
                            }
                            className="min-h-[40px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <span>+ Tambah Checkpoint di Area Ini</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {filteredCheckpoints.map((cp) => {
                          const catMeta = getCategoryMeta(cp.category);
                          return (
                            <div
                              key={cp.id}
                              className="rounded-[10px] bg-[#111113] border border-[#2E2E32] hover:border-[#D4A84B]/45 p-3.5 text-xs space-y-2 flex flex-col justify-between transition-[border-color,background-color] duration-150"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-semibold text-[13px] text-[#F5F5F7] break-words">
                                    {cp.name}
                                  </span>
                                  <span
                                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${catMeta.badgeClass}`}
                                  >
                                    {catMeta.shortLabel}
                                  </span>
                                </div>
                                {cp.locationDetail && (
                                  <p className="text-[#A1A1A6]">{cp.locationDetail}</p>
                                )}
                                {cp.taskDescription && (
                                  <p className="text-[11px] text-[#6B6B70] line-clamp-2">
                                    {cp.taskDescription}
                                  </p>
                                )}
                                <p className="font-mono text-[11px] text-[#A1A1A6] pt-0.5">
                                  Kode QR:{' '}
                                  <span className="text-[#D4A84B]">{cp.qrCodeToken}</span>
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 pt-2 mt-auto border-t border-[#2E2E32]">
                                <button
                                  type="button"
                                  onClick={() => setCpPrintTarget(cp)}
                                  aria-label={`Cetak QR ${cp.name}`}
                                  className="min-h-[34px] flex-1 px-2.5 rounded-lg bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-[11px] font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-1 transition-colors"
                                >
                                  <Printer className="w-3 h-3" aria-hidden="true" />
                                  <span>Cetak QR</span>
                                </button>
                                {canManageCheckpoints && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCpFormState({
                                          isOpen: true,
                                          mode: 'edit',
                                          checkpoint: cp,
                                        })
                                      }
                                      aria-label={`Edit ${cp.name}`}
                                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-[#D4A84B] transition-colors"
                                    >
                                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setCpDeleteTarget(cp)}
                                      aria-label={`Hapus ${cp.name}`}
                                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 border border-[#FF3B30]/25 text-[#FF3B30] transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : personnel.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#A1A1A6]">
                    Belum ada personil yang ditempatkan di area ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {personnel.map((emp) => (
                      <Link
                        key={emp.id}
                        to={`/karyawan/${emp.id}`}
                        className="rounded-[10px] bg-[#111113] border border-[#2E2E32] hover:border-[#D4A84B]/50 hover:bg-[#161619] p-3 text-xs flex items-center justify-between gap-2 transition-colors group"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F5F5F7] group-hover:text-[#D4A84B] transition-colors truncate">
                            {emp.fullName}
                          </p>
                          <p className="text-[#A1A1A6] truncate">
                            @{emp.username} / {roleNameMap[emp.role] || emp.role}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${
                            emp.isActive !== false
                              ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                              : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                          }`}
                        >
                          {emp.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      <DeleteAreaConfirmModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={async (deletedSite, permanent) => {
          if (permanent) {
            navigate('/lokasi', {
              replace: true,
              state: { toast: `Area "${deletedSite.name}" berhasil dihapus permanen.` },
            });
            return;
          }
          setToast(`Area "${deletedSite.name}" berhasil dinonaktifkan.`);
          await loadDetail();
        }}
      />

      {site && (
        <>
          <CheckpointFormModal
            isOpen={cpFormState.isOpen}
            mode={cpFormState.mode}
            sites={[site]}
            lockedSiteId={site.id}
            initialCheckpoint={cpFormState.checkpoint}
            onClose={() => setCpFormState({ isOpen: false, mode: 'create', checkpoint: null })}
            onSuccess={async (saved, mode) => {
              setToast(
                mode === 'edit'
                  ? `Checkpoint "${saved.name}" berhasil diperbarui.`
                  : `Checkpoint "${saved.name}" (${saved.qrCodeToken}) berhasil ditambahkan ke ${site.name}.`,
              );
              await loadDetail();
            }}
          />

          <DeleteCheckpointConfirmModal
            target={cpDeleteTarget}
            onClose={() => setCpDeleteTarget(null)}
            onSuccess={async (deleted) => {
              setToast(`Checkpoint "${deleted.name}" berhasil dinonaktifkan.`);
              await loadDetail();
            }}
          />

          <PrintCheckpointQrModal
            isOpen={Boolean(cpPrintTarget)}
            checkpoint={cpPrintTarget}
            onClose={() => setCpPrintTarget(null)}
          />

          <BatchPrintCheckpointQrModal
            isOpen={isBatchPrintOpen}
            siteName={site.name}
            categoryLabel={checkpointCategoryFilter || 'Semua Divisi'}
            items={filteredCheckpoints}
            onClose={() => setIsBatchPrintOpen(false)}
          />
        </>
      )}
    </UnifiedShell>
  );
};
