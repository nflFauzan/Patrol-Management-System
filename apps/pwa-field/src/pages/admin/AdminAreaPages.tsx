import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { Site, SiteDetailResponse, SiteRoleOption } from '@patrol/types';
import { UnifiedShell } from '../../components/layout/UnifiedShell';
import { AreaFormView } from '../../components/admin/AreaFormView';
import { AreaLeafletMap } from '../../components/admin/AreaLeafletMap';
import { DeleteAreaConfirmModal } from '../../components/admin/DeleteAreaConfirmModal';
import { useAuth } from '../../context/AuthContext';
import { sitesApi } from '../../services/api';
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
  QrCode,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';

const SITE_MANAGER_ROLES = new Set(['ADMIN_SUPER', 'ADMIN_AREA', 'OPS_MANAGER', 'SUPER_ADMIN']);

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
    navigate(`/lokasi/area/${id}`, {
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
          onCancel={() => navigate(`/lokasi/area/${id}`)}
        />
      )}
    </UnifiedShell>
  );
};

export const AdminAreaDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [detail, setDetail] = useState<SiteDetailResponse | null>(null);
  const [roleOptions, setRoleOptions] = useState<SiteRoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resourceTab, setResourceTab] = useState<'checkpoints' | 'personnel'>('checkpoints');
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const canManage = Boolean(user?.role && SITE_MANAGER_ROLES.has(user.role));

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
      const [detailRes, rolesRes] = await Promise.all([
        sitesApi.getDetail(id),
        sitesApi.getShiftRoles().catch(() => []),
      ]);
      setDetail(detailRes);
      setRoleOptions(Array.isArray(rolesRes) ? rolesRes : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Gagal memuat detail area.');
    } finally {
      setLoading(false);
    }
  }, [id]);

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
  const checkpoints = detail?.checkpoints || [];
  const personnel = detail?.personnel || [];
  const shifts = site?.shifts || [];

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
              <div className="text-xs text-[#A1A1A6] flex items-center gap-1.5">
                <Link to="/lokasi" className="hover:text-[#D4A84B] transition-colors">
                  Lokasi &amp; Pos QR
                </Link>
                <span>/</span>
                <span className="text-[#F5F5F7]">Detail Area</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold text-[#F5F5F7] break-words">{site.name}</h1>
                <span className="font-mono text-xs bg-[#1A1A1D] border border-[#2E2E32] px-2.5 py-0.5 rounded-md text-[#F5F5F7]">
                  {site.code}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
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
                  {site.isActive !== false && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(site)}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 border border-[#FF3B30]/30 text-[#FF3B30] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Nonaktifkan</span>
                    </button>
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
                <div className="flex flex-wrap gap-2 border-b border-[#2E2E32] pb-3">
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

                {resourceTab === 'checkpoints' ? (
                  checkpoints.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#A1A1A6]">
                      Belum ada pos checkpoint QR pada area ini.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {checkpoints.map((cp) => (
                        <div
                          key={cp.id}
                          className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#F5F5F7]">{cp.name}</span>
                            {cp.category && (
                              <span className="text-[11px] text-[#D4A84B]">{cp.category}</span>
                            )}
                          </div>
                          {cp.locationDetail && (
                            <p className="text-[#A1A1A6]">{cp.locationDetail}</p>
                          )}
                          {cp.qrCodeToken && (
                            <p className="font-mono text-[11px] text-[#A1A1A6]">
                              Kode QR: <span className="text-[#F5F5F7]">{cp.qrCodeToken}</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                ) : personnel.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#A1A1A6]">
                    Belum ada personil yang ditempatkan di area ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {personnel.map((emp) => (
                      <div
                        key={emp.id}
                        className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-3 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F5F5F7] truncate">{emp.fullName}</p>
                          <p className="text-[#A1A1A6] truncate">
                            @{emp.username} / {roleNameMap[emp.role] || emp.role}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            emp.isActive !== false
                              ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                              : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                          }`}
                        >
                          {emp.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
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
        onSuccess={async (deletedSite) => {
          setToast(`Area "${deletedSite.name}" berhasil dinonaktifkan.`);
          await loadDetail();
        }}
      />
    </UnifiedShell>
  );
};
