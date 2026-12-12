import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Site, SiteRoleOption, SiteShift } from '@patrol/types';
import {
  ArrowLeft,
  Building2,
  Loader2,
  MapPin,
  Phone,
  Radar,
  UserCheck,
} from 'lucide-react';
import { AreaLeafletMap } from './AreaLeafletMap';
import { AreaShiftEditor, DEFAULT_DYNAMIC_SHIFTS } from './AreaShiftEditor';
import { sitesApi } from '../../services/api';

interface AreaFormViewProps {
  mode: 'create' | 'edit';
  initialSite?: Site | null;
  onSubmit: (payload: Partial<Site>) => Promise<void>;
  onCancel: () => void;
}

const FACILITY_TYPES = [
  'Kantor Pusat',
  'Kantor Cabang',
  'Pabrik',
  'Gudang',
  'Logistik',
  'Kawasan',
  'Lainnya',
];

const SECTION_CLASS = 'rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 sm:p-6 space-y-4';
const INPUT_CLASS =
  'w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors';
const LABEL_CLASS = 'block text-xs font-medium text-[#A1A1A6] mb-1.5';

function buildInitialShifts(site?: Site | null): SiteShift[] {
  if (site?.shifts && site.shifts.length > 0) {
    return site.shifts.map((s, idx) => ({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      targetRoles: Array.isArray(s.targetRoles) ? s.targetRoles : [],
      sortOrder: s.sortOrder ?? idx,
    }));
  }
  if (site) {
    return [
      {
        name: 'Shift Pagi',
        startTime: site.shiftPagiIn || site.shiftPagiMasuk || '07:00:00',
        endTime: site.shiftPagiOut || site.shiftPagiPulang || '15:00:00',
        targetRoles: [],
        sortOrder: 0,
      },
      {
        name: 'Shift Siang',
        startTime: site.shiftSiangIn || site.shiftSiangMasuk || '15:00:00',
        endTime: site.shiftSiangOut || site.shiftSiangPulang || '23:00:00',
        targetRoles: [],
        sortOrder: 1,
      },
      {
        name: 'Shift Malam',
        startTime: site.shiftMalamIn || site.shiftMalamMasuk || '23:00:00',
        endTime: site.shiftMalamOut || site.shiftMalamPulang || '07:00:00',
        targetRoles: [],
        sortOrder: 2,
      },
    ];
  }
  return DEFAULT_DYNAMIC_SHIFTS.map((s) => ({ ...s, targetRoles: [] }));
}

export const AreaFormView: React.FC<AreaFormViewProps> = ({
  mode,
  initialSite,
  onSubmit,
  onCancel,
}) => {
  const [name, setName] = useState(initialSite?.name || '');
  const [code, setCode] = useState(initialSite?.code || '');
  const [facilityType, setFacilityType] = useState(initialSite?.facilityType || 'Kantor Pusat');
  const [city, setCity] = useState(initialSite?.city || '');
  const [isActive, setIsActive] = useState(initialSite?.isActive ?? true);
  const [address, setAddress] = useState(initialSite?.address || '');
  const [description, setDescription] = useState(initialSite?.description || '');
  const [picName, setPicName] = useState(initialSite?.picName || '');
  const [picPhone, setPicPhone] = useState(initialSite?.picPhone || '');
  const [latitude, setLatitude] = useState<number>(initialSite?.latitude ?? -6.2088);
  const [longitude, setLongitude] = useState<number>(initialSite?.longitude ?? 106.8456);
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState<number>(
    initialSite?.geofenceRadiusMeters || 100,
  );
  const [radiusInput, setRadiusInput] = useState<string>(
    String(initialSite?.geofenceRadiusMeters || 100),
  );
  const [shifts, setShifts] = useState<SiteShift[]>(() => buildInitialShifts(initialSite));
  const [roleOptions, setRoleOptions] = useState<SiteRoleOption[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    sitesApi
      .getShiftRoles()
      .then((res) => setRoleOptions(Array.isArray(res) ? res : []))
      .catch(() => setRoleOptions([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const failValidation = (msg: string, focusId?: string) => {
      setFormError(msg);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (focusId) {
        window.setTimeout(() => {
          document.getElementById(focusId)?.focus();
        }, 180);
      }
    };

    if (!name.trim()) {
      failValidation('Nama Area / Site wajib diisi.', `area-name-${mode}`);
      return;
    }
    if (!city.trim()) {
      failValidation('Kota / Wilayah wajib diisi.', `area-city-${mode}`);
      return;
    }
    if (!address.trim()) {
      failValidation('Alamat lokasi lengkap wajib diisi.', `area-address-${mode}`);
      return;
    }

    const trimmedPicPhone = picPhone.trim();
    if (trimmedPicPhone) {
      const hasValidChars = /^[0-9+\-\s()]+$/.test(trimmedPicPhone);
      const digitCount = trimmedPicPhone.replace(/\D/g, '').length;
      if (!hasValidChars || digitCount < 8 || digitCount > 20) {
        failValidation(
          'Nomor HP / WhatsApp PIC harus berisi 8 hingga 20 digit angka yang valid (contoh: 081234567890).',
          `area-pic-phone-${mode}`,
        );
        return;
      }
    }

    const parsedRadius = parseInt(radiusInput, 10);
    if (!Number.isFinite(parsedRadius) || parsedRadius < 20 || parsedRadius > 5000) {
      failValidation('Radius geofence harus antara 20 hingga 5000 meter.');
      return;
    }

    if (shifts.length === 0 || shifts.some((s) => !s.name.trim())) {
      failValidation('Setiap baris shift wajib memiliki nama shift.');
      return;
    }

    const finalRadius = parsedRadius;

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim() || undefined,
        facilityType,
        city: city.trim(),
        isActive: mode === 'create' ? true : isActive,
        address: address.trim(),
        description: description.trim() || null,
        picName: picName.trim() || null,
        picPhone: picPhone.trim() || null,
        latitude,
        longitude,
        geofenceRadiusMeters: finalRadius,
        shifts: shifts.map((s, idx) => ({
          name: s.name.trim(),
          startTime: s.startTime,
          endTime: s.endTime,
          targetRoles: Array.isArray(s.targetRoles) ? s.targetRoles : [],
          sortOrder: idx,
        })),
      });
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message || err?.message || 'Gagal menyimpan data area ke server.',
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="animate-surface-enter max-w-5xl mx-auto space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#2E2E32]">
        <div className="space-y-1 min-w-0">
          <nav aria-label="Breadcrumb" className="text-xs text-[#A1A1A6] flex items-center gap-1.5">
            <Link to="/lokasi" className="hover:text-[#D4A84B] transition-colors">
              Lokasi &amp; Area
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#F5F5F7]">
              {mode === 'create' ? 'Tambah Area Baru' : `Edit ${initialSite?.name || 'Area'}`}
            </span>
          </nav>
          <h2 className="text-lg sm:text-xl font-semibold text-[#F5F5F7] truncate">
            {mode === 'create'
              ? 'Tambah Area / Site Baru'
              : `Edit Area / Site: ${initialSite?.name || ''}`}
          </h2>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-4 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali</span>
        </button>
      </div>

      {formError && (
        <div
          role="alert"
          className="bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] px-4 py-3 rounded-[10px] text-xs font-medium"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Section 1: Informasi Umum & Tipe Fasilitas */}
        <section className={SECTION_CLASS}>
          <div className="flex items-center gap-3 border-b border-[#2E2E32] pb-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
              <Building2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                Informasi Umum &amp; Tipe Fasilitas
              </h2>
              <p className="text-xs text-[#A1A1A6]">Identitas lokasi, tipe bangunan, dan alamat fisik area</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor={`area-name-${mode}`} className={LABEL_CLASS}>
                Nama Area / Site <span className="text-[#FF3B30]">*</span>
              </label>
              <input
                id={`area-name-${mode}`}
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: PT. Mall Jakarta atau Gudang Logistik C4"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={`area-code-${mode}`} className={LABEL_CLASS}>
                Kode Area
              </label>
              <input
                id={`area-code-${mode}`}
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Otomatis jika kosong"
                maxLength={20}
                className={`${INPUT_CLASS} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
              />
            </div>
          </div>

          <div className={`grid grid-cols-1 ${mode === 'edit' ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
            <div>
              <label htmlFor={`area-type-${mode}`} className={LABEL_CLASS}>
                Tipe Fasilitas <span className="text-[#FF3B30]">*</span>
              </label>
              <select
                id={`area-type-${mode}`}
                value={facilityType}
                onChange={(e) => setFacilityType(e.target.value)}
                className={INPUT_CLASS}
              >
                {FACILITY_TYPES.map((type) => (
                  <option key={type} value={type} className="bg-[#1A1A1D] text-[#F5F5F7]">
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`area-city-${mode}`} className={LABEL_CLASS}>
                Kota / Wilayah <span className="text-[#FF3B30]">*</span>
              </label>
              <input
                id={`area-city-${mode}`}
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Contoh: Jakarta Selatan"
                className={INPUT_CLASS}
              />
            </div>

            {mode === 'edit' && (
              <div>
                <span className={LABEL_CLASS}>Status Operasional</span>
                <div className="min-h-[44px] px-3.5 py-2.5 rounded-[10px] bg-[#111113] border border-[#2E2E32] flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                      isActive
                        ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                        : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                    }`}
                  >
                    {isActive ? 'Aktif Beroperasi' : 'Nonaktif'}
                  </span>
                  <span className="text-[11px] text-[#A1A1A6] text-right">
                    Ubah melalui halaman Detail Area
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`area-address-${mode}`} className={LABEL_CLASS}>
                Alamat / Lokasi Lengkap <span className="text-[#FF3B30]">*</span>
              </label>
              <div className="relative">
                <MapPin
                  aria-hidden="true"
                  className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id={`area-address-${mode}`}
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Jenderal Sudirman Kav. 10"
                  className={`${INPUT_CLASS} pl-9`}
                />
              </div>
            </div>

            <div>
              <label htmlFor={`area-desc-${mode}`} className={LABEL_CLASS}>
                Deskripsi (Opsional)
              </label>
              <input
                id={`area-desc-${mode}`}
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Keterangan singkat zona atau gedung"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </section>

        {/* Section 2: Kontak PIC (Tanpa field Jam Operasional Fasilitas) */}
        <section className={SECTION_CLASS}>
          <div className="flex items-center gap-3 border-b border-[#2E2E32] pb-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#34C759]/10 border border-[#34C759]/25 flex items-center justify-center text-[#34C759]">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                Kontak Penanggung Jawab (PIC)
              </h2>
              <p className="text-xs text-[#A1A1A6]">
                Supervisor koordinasi area dan kontak darurat yang dapat dihubungi petugas
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`area-pic-${mode}`} className={LABEL_CLASS}>
                Nama PIC Area
              </label>
              <input
                id={`area-pic-${mode}`}
                type="text"
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor={`area-phone-${mode}`} className={LABEL_CLASS}>
                No. HP / WhatsApp PIC
              </label>
              <div className="relative">
                <Phone
                  aria-hidden="true"
                  className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  id={`area-phone-${mode}`}
                  type="tel"
                  value={picPhone}
                  onChange={(e) => setPicPhone(e.target.value)}
                  placeholder="081234567890"
                  className={`${INPUT_CLASS} pl-9 font-mono tabular-nums`}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Peta Lokasi & Geofence */}
        <section className={SECTION_CLASS}>
          <div className="flex items-center gap-3 border-b border-[#2E2E32] pb-3.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
              <Radar className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
                Titik Koordinat GPS &amp; Radius Geofence
              </h2>
              <p className="text-xs text-[#A1A1A6]">
                Cari alamat di peta, klik lokasi, atau geser pin emas untuk menentukan titik pusat absensi
              </p>
            </div>
          </div>

          <AreaLeafletMap
            latitude={latitude}
            longitude={longitude}
            onChangeLocation={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            mode={mode}
            areaName={name || 'Area Baru'}
            geofenceRadius={geofenceRadiusMeters}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label htmlFor={`area-lat-${mode}`} className={LABEL_CLASS}>
                Latitude <span className="text-[#FF3B30]">*</span>
              </label>
              <input
                id={`area-lat-${mode}`}
                type="number"
                step="any"
                required
                value={latitude}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed)) setLatitude(parsed);
                }}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor={`area-lon-${mode}`} className={LABEL_CLASS}>
                Longitude <span className="text-[#FF3B30]">*</span>
              </label>
              <input
                id={`area-lon-${mode}`}
                type="number"
                step="any"
                required
                value={longitude}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed)) setLongitude(parsed);
                }}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor={`area-radius-${mode}`} className={LABEL_CLASS}>
                Radius Geofence (20 - 5000 meter) <span className="text-[#FF3B30]">*</span>
              </label>
              <input
                id={`area-radius-${mode}`}
                type="number"
                min={20}
                max={5000}
                required
                value={radiusInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setRadiusInput(raw);
                  const parsed = parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 20 && parsed <= 5000) {
                    setGeofenceRadiusMeters(parsed);
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(radiusInput, 10);
                  const clamped = Number.isFinite(parsed)
                    ? Math.min(5000, Math.max(20, parsed))
                    : 100;
                  setGeofenceRadiusMeters(clamped);
                  setRadiusInput(String(clamped));
                }}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>
        </section>

        {/* Section 4: Pengaturan Jam Kerja Shift Operasional (Dynamic) */}
        <AreaShiftEditor shifts={shifts} onChange={setShifts} roleOptions={roleOptions} />

        {/* Footer Actions */}
        <div className="flex flex-wrap justify-end gap-3 pt-2 pb-6">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="min-h-[44px] px-5 rounded-[10px] bg-[#1A1A1D] hover:bg-[#242428] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[44px] px-6 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>{mode === 'create' ? 'Simpan Area' : 'Simpan Perubahan'}</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
