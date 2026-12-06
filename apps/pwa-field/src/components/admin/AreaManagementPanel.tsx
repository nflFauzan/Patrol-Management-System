import React, { useEffect, useMemo, useState } from 'react';
import type { Site } from '@patrol/types';
import {
  Plus,
  Pencil,
  Trash2,
  MapPin,
  Clock,
  Building2,
  AlertTriangle,
  Check,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Phone,
  UserCheck,
  Radar,
  Loader2,
  ArrowLeft,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import { AreaLeafletMap } from './AreaLeafletMap';
import { authApi } from '../../services/api';

interface AreaManagementPanelProps {
  sites: Site[];
  loading: boolean;
  loadError: string | null;
  canManage: boolean;
  checkpointsCount: Record<string, number>;
  personnelCount: Record<string, number>;
  onRefresh: () => Promise<void>;
  onCreateSite: (payload: Partial<Site>) => Promise<Site>;
  onUpdateSite: (id: string, payload: Partial<Site>) => Promise<Site>;
  onDeleteSite: (id: string) => Promise<void>;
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

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

interface ShiftFormValues {
  pagiInJam: string;
  pagiInMenit: string;
  pagiOutJam: string;
  pagiOutMenit: string;
  siangInJam: string;
  siangInMenit: string;
  siangOutJam: string;
  siangOutMenit: string;
  malamInJam: string;
  malamInMenit: string;
  malamOutJam: string;
  malamOutMenit: string;
  staffInJam: string;
  staffInMenit: string;
  staffOutJam: string;
  staffOutMenit: string;
  chiefInJam: string;
  chiefInMenit: string;
  chiefOutJam: string;
  chiefOutMenit: string;
}

interface SiteFormValues {
  name: string;
  code: string;
  facilityType: string;
  address: string;
  city: string;
  description: string;
  picName: string;
  picPhone: string;
  operationalHours: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  radiusInput: string;
  isActive: boolean;
  shifts: ShiftFormValues;
}

function parseTime(timeStr?: string): { jam: string; menit: string } {
  if (!timeStr) return { jam: '00', menit: '00' };
  const parts = timeStr.split(':');
  const jam = (parts[0] || '00').padStart(2, '0');
  const m = parseInt(parts[1] || '00', 10);
  const roundedM = Math.floor((Number.isFinite(m) ? m : 0) / 5) * 5;
  return { jam, menit: String(roundedM).padStart(2, '0') };
}

function formatTime(jam: string, menit: string): string {
  return `${jam}:${menit}:00`;
}

function isCrossDayShift(inJam: string, inMenit: string, outJam: string, outMenit: string): boolean {
  const start = parseInt(inJam, 10) * 60 + parseInt(inMenit, 10);
  const end = parseInt(outJam, 10) * 60 + parseInt(outMenit, 10);
  return end <= start;
}

function createInitialFormValues(site?: Site | null): SiteFormValues {
  const pIn = parseTime(site?.shiftPagiIn || site?.shiftPagiMasuk || '07:00');
  const pOut = parseTime(site?.shiftPagiOut || site?.shiftPagiPulang || '15:00');
  const sIn = parseTime(site?.shiftSiangIn || site?.shiftSiangMasuk || '15:00');
  const sOut = parseTime(site?.shiftSiangOut || site?.shiftSiangPulang || '23:00');
  const mIn = parseTime(site?.shiftMalamIn || site?.shiftMalamMasuk || '23:00');
  const mOut = parseTime(site?.shiftMalamOut || site?.shiftMalamPulang || '07:00');
  const stIn = parseTime(site?.shiftStaffIn || site?.shiftStafMasuk || '08:00');
  const stOut = parseTime(site?.shiftStaffOut || site?.shiftStafPulang || '17:00');
  const chIn = parseTime(site?.shiftChiefIn || site?.shiftChiefMasuk || '08:00');
  const chOut = parseTime(site?.shiftChiefOut || site?.shiftChiefPulang || '17:00');
  const radius = site?.geofenceRadiusMeters || 100;

  return {
    name: site?.name || '',
    code: site?.code || '',
    facilityType: site?.facilityType || 'Kantor Pusat',
    address: site?.address || '',
    city: site?.city || 'Jakarta',
    description: site?.description || '',
    picName: site?.picName || '',
    picPhone: site?.picPhone || '',
    operationalHours: site?.operationalHours || '24 Jam (3 Shift)',
    latitude: site?.latitude ?? -6.2088,
    longitude: site?.longitude ?? 106.8456,
    geofenceRadiusMeters: radius,
    radiusInput: String(radius),
    isActive: site?.isActive ?? true,
    shifts: {
      pagiInJam: pIn.jam,
      pagiInMenit: pIn.menit,
      pagiOutJam: pOut.jam,
      pagiOutMenit: pOut.menit,
      siangInJam: sIn.jam,
      siangInMenit: sIn.menit,
      siangOutJam: sOut.jam,
      siangOutMenit: sOut.menit,
      malamInJam: mIn.jam,
      malamInMenit: mIn.menit,
      malamOutJam: mOut.jam,
      malamOutMenit: mOut.menit,
      staffInJam: stIn.jam,
      staffInMenit: stIn.menit,
      staffOutJam: stOut.jam,
      staffOutMenit: stOut.menit,
      chiefInJam: chIn.jam,
      chiefInMenit: chIn.menit,
      chiefOutJam: chOut.jam,
      chiefOutMenit: chOut.menit,
    },
  };
}

const SECTION_CARD_CLASS = 'rounded-[10px] border border-[#2E2E32] bg-[#111113] p-4 sm:p-5 space-y-4';
const INPUT_CLASS =
  'w-full min-h-[44px] bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition';
const LABEL_CLASS = 'block text-xs font-medium text-[#A1A1A6] mb-1.5';

function TimeSelector({
  label,
  jam,
  menit,
  onChangeJam,
  onChangeMenit,
}: {
  label: string;
  jam: string;
  menit: string;
  onChangeJam: (v: string) => void;
  onChangeMenit: (v: string) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 bg-[#1A1A1D] border border-[#2E2E32] focus-within:border-[#D4A84B] rounded-lg px-2.5 py-1.5 transition">
      <select
        aria-label={`Jam ${label}`}
        value={jam}
        onChange={(e) => onChangeJam(e.target.value)}
        className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7] bg-transparent focus:outline-none"
      >
        {HOURS.map((h) => (
          <option key={h} value={h} className="bg-[#1A1A1D] text-[#F5F5F7]">
            {h}
          </option>
        ))}
      </select>
      <span className="text-[#6B6B70] font-mono font-bold">:</span>
      <select
        aria-label={`Menit ${label}`}
        value={menit}
        onChange={(e) => onChangeMenit(e.target.value)}
        className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7] bg-transparent focus:outline-none"
      >
        {MINUTES.map((m) => (
          <option key={m} value={m} className="bg-[#1A1A1D] text-[#F5F5F7]">
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}

function AreaFormFields({
  form,
  setForm,
  mode,
}: {
  form: SiteFormValues;
  setForm: React.Dispatch<React.SetStateAction<SiteFormValues>>;
  mode: 'create' | 'edit';
}) {
  const shiftRows: Array<{
    label: string;
    inJamKey: keyof ShiftFormValues;
    inMenitKey: keyof ShiftFormValues;
    outJamKey: keyof ShiftFormValues;
    outMenitKey: keyof ShiftFormValues;
  }> = [
    {
      label: 'Shift Pagi (Security & Cleaning)',
      inJamKey: 'pagiInJam',
      inMenitKey: 'pagiInMenit',
      outJamKey: 'pagiOutJam',
      outMenitKey: 'pagiOutMenit',
    },
    {
      label: 'Shift Siang (Security & Cleaning)',
      inJamKey: 'siangInJam',
      inMenitKey: 'siangInMenit',
      outJamKey: 'siangOutJam',
      outMenitKey: 'siangOutMenit',
    },
    {
      label: 'Shift Malam (Lintas Hari)',
      inJamKey: 'malamInJam',
      inMenitKey: 'malamInMenit',
      outJamKey: 'malamOutJam',
      outMenitKey: 'malamOutMenit',
    },
    {
      label: 'Staff & Driver Logistik',
      inJamKey: 'staffInJam',
      inMenitKey: 'staffInMenit',
      outJamKey: 'staffOutJam',
      outMenitKey: 'staffOutMenit',
    },
    {
      label: 'Chief Security / Danru',
      inJamKey: 'chiefInJam',
      inMenitKey: 'chiefInMenit',
      outJamKey: 'chiefOutJam',
      outMenitKey: 'chiefOutMenit',
    },
  ];

  const updateShift = (key: keyof ShiftFormValues, val: string) => {
    setForm((prev) => ({
      ...prev,
      shifts: { ...prev.shifts, [key]: val },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Section 1: Informasi Umum & Tipe Fasilitas */}
      <section className={SECTION_CARD_CLASS}>
        <div className="flex items-center gap-2.5 border-b border-[#2E2E32] pb-3">
          <div className="w-8 h-8 rounded-lg bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F7]">Informasi Umum &amp; Tipe Fasilitas</h3>
            <p className="text-[11px] text-[#A1A1A6]">Identitas lokasi, tipe gedung, dan status operasional area</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="md:col-span-2">
            <label htmlFor={`area-name-${mode}`} className={LABEL_CLASS}>
              Nama Area / Site <span className="text-[#FF3B30]">*</span>
            </label>
            <input
              id={`area-name-${mode}`}
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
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
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="Otomatis jika kosong"
              maxLength={20}
              className={`${INPUT_CLASS} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor={`area-type-${mode}`} className={LABEL_CLASS}>
              Tipe Fasilitas <span className="text-[#FF3B30]">*</span>
            </label>
            <select
              id={`area-type-${mode}`}
              value={form.facilityType}
              onChange={(e) => setForm((p) => ({ ...p, facilityType: e.target.value }))}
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
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              placeholder="Contoh: Jakarta Selatan"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`area-status-${mode}`} className={LABEL_CLASS}>
              Status Operasional
            </label>
            <select
              id={`area-status-${mode}`}
              value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.value === 'ACTIVE' }))}
              className={INPUT_CLASS}
            >
              <option value="ACTIVE" className="bg-[#1A1A1D] text-[#F5F5F7]">
                Aktif Beroperasi
              </option>
              <option value="INACTIVE" className="bg-[#1A1A1D] text-[#F5F5F7]">
                Nonaktif
              </option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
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
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Keterangan singkat zona atau gedung"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </section>

      {/* Section 2: Kontak PIC & Jam Operasional */}
      <section className={SECTION_CARD_CLASS}>
        <div className="flex items-center gap-2.5 border-b border-[#2E2E32] pb-3">
          <div className="w-8 h-8 rounded-lg bg-[#34C759]/10 border border-[#34C759]/25 flex items-center justify-center text-[#34C759]">
            <UserCheck className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Kontak Penanggung Jawab (PIC) &amp; Operasional
            </h3>
            <p className="text-[11px] text-[#A1A1A6]">Supervisor koordinasi lokasi dan jam layanan operasional</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label htmlFor={`area-pic-${mode}`} className={LABEL_CLASS}>
              Nama PIC Area
            </label>
            <input
              id={`area-pic-${mode}`}
              type="text"
              value={form.picName}
              onChange={(e) => setForm((p) => ({ ...p, picName: e.target.value }))}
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
                value={form.picPhone}
                onChange={(e) => setForm((p) => ({ ...p, picPhone: e.target.value }))}
                placeholder="081234567890"
                className={`${INPUT_CLASS} pl-9 font-mono tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label htmlFor={`area-hours-${mode}`} className={LABEL_CLASS}>
              Jam Operasional Fasilitas
            </label>
            <div className="relative">
              <Clock
                aria-hidden="true"
                className="w-4 h-4 text-[#A1A1A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id={`area-hours-${mode}`}
                type="text"
                value={form.operationalHours}
                onChange={(e) => setForm((p) => ({ ...p, operationalHours: e.target.value }))}
                placeholder="24 Jam (3 Shift)"
                className={`${INPUT_CLASS} pl-9`}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Peta Lokasi & Geofence */}
      <section className={SECTION_CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2E32] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
              <Radar className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#F5F5F7]">
                Titik Koordinat GPS &amp; Radius Geofence
              </h3>
              <p className="text-[11px] text-[#A1A1A6]">
                Cari alamat di peta, klik lokasi, atau geser pin emas untuk menentukan titik pusat absensi
              </p>
            </div>
          </div>
        </div>

        <AreaLeafletMap
          latitude={form.latitude}
          longitude={form.longitude}
          onChangeLocation={(lat, lng) => setForm((p) => ({ ...p, latitude: lat, longitude: lng }))}
          mode={mode}
          areaName={form.name || 'Area Baru'}
          geofenceRadius={form.geofenceRadiusMeters}
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          <div>
            <label htmlFor={`area-lat-${mode}`} className={LABEL_CLASS}>
              Latitude <span className="text-[#FF3B30]">*</span>
            </label>
            <input
              id={`area-lat-${mode}`}
              type="number"
              step="any"
              required
              value={form.latitude}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (Number.isFinite(parsed)) {
                  setForm((p) => ({ ...p, latitude: parsed }));
                }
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
              value={form.longitude}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (Number.isFinite(parsed)) {
                  setForm((p) => ({ ...p, longitude: parsed }));
                }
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
              value={form.radiusInput}
              onChange={(e) => {
                const raw = e.target.value;
                const parsed = parseInt(raw, 10);
                setForm((p) => ({
                  ...p,
                  radiusInput: raw,
                  geofenceRadiusMeters:
                    Number.isFinite(parsed) && parsed >= 20 && parsed <= 5000
                      ? parsed
                      : p.geofenceRadiusMeters,
                }));
              }}
              onBlur={() => {
                const parsed = parseInt(form.radiusInput, 10);
                const clamped = Number.isFinite(parsed)
                  ? Math.min(5000, Math.max(20, parsed))
                  : 100;
                setForm((p) => ({
                  ...p,
                  geofenceRadiusMeters: clamped,
                  radiusInput: String(clamped),
                }));
              }}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>
      </section>

      {/* Section 4: Pengaturan Jam Kerja Shift Operasional */}
      <section className={SECTION_CARD_CLASS}>
        <div className="flex items-center gap-2.5 border-b border-[#2E2E32] pb-3">
          <div className="w-8 h-8 rounded-lg bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#F5F5F7]">
              Pengaturan Jam Kerja Shift Operasional
            </h3>
            <p className="text-[11px] text-[#A1A1A6]">
              Jadwal masuk dan pulang per grup operasional sebagai acuan keterlambatan serta lembur
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          {shiftRows.map((row) => {
            const crossDay = isCrossDayShift(
              form.shifts[row.inJamKey],
              form.shifts[row.inMenitKey],
              form.shifts[row.outJamKey],
              form.shifts[row.outMenitKey],
            );
            return (
              <div
                key={row.label}
                className="p-3 rounded-[10px] bg-[#1A1A1D] border border-[#2E2E32] flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[#F5F5F7] block">{row.label}</span>
                  {crossDay && (
                    <span className="text-[10px] text-[#D4A84B] font-medium">
                      Pulang hari berikutnya (+1 hari)
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <TimeSelector
                    label={`Masuk ${row.label}`}
                    jam={form.shifts[row.inJamKey]}
                    menit={form.shifts[row.inMenitKey]}
                    onChangeJam={(v) => updateShift(row.inJamKey, v)}
                    onChangeMenit={(v) => updateShift(row.inMenitKey, v)}
                  />
                  <span className="text-[#6B6B70] font-mono font-bold">-</span>
                  <TimeSelector
                    label={`Pulang ${row.label}`}
                    jam={form.shifts[row.outJamKey]}
                    menit={form.shifts[row.outMenitKey]}
                    onChangeJam={(v) => updateShift(row.outJamKey, v)}
                    onChangeMenit={(v) => updateShift(row.outMenitKey, v)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export const AreaManagementPanel: React.FC<AreaManagementPanelProps> = ({
  sites,
  loading,
  loadError,
  canManage,
  checkpointsCount,
  personnelCount,
  onRefresh,
  onCreateSite,
  onUpdateSite,
  onDeleteSite,
}) => {
  const [activeView, setActiveView] = useState<'LIST' | 'EDIT'>('LIST');
  const [isTambahModalOpen, setIsTambahModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [editingSite, setEditingSite] = useState<Site | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [pageSize] = useState<number>(8);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [adminPassword, setAdminPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const [tambahForm, setTambahForm] = useState<SiteFormValues>(() => createInitialFormValues());
  const [editForm, setEditForm] = useState<SiteFormValues>(() => createInitialFormValues());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !isSubmitting) {
          setDeleteTarget(null);
        } else if (isTambahModalOpen && !isSubmitting) {
          setIsTambahModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget, isTambahModalOpen, isSubmitting]);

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
        (s.picName && s.picName.toLowerCase().includes(q))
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

  const buildPayloadFromForm = (form: SiteFormValues): Partial<Site> => {
    const parsedRadius = parseInt(form.radiusInput, 10);
    const radius = Number.isFinite(parsedRadius)
      ? Math.min(5000, Math.max(20, parsedRadius))
      : Math.min(5000, Math.max(20, form.geofenceRadiusMeters || 100));

    return {
      name: form.name.trim(),
      code: form.code.trim() || undefined,
      description: form.description.trim() || null,
      address: form.address.trim(),
      city: form.city.trim() || 'Indonesia',
      facilityType: form.facilityType,
      picName: form.picName.trim() || null,
      picPhone: form.picPhone.trim() || null,
      operationalHours: form.operationalHours.trim() || null,
      latitude: form.latitude,
      longitude: form.longitude,
      geofenceRadiusMeters: radius,
      isActive: form.isActive,
      shiftPagiIn: formatTime(form.shifts.pagiInJam, form.shifts.pagiInMenit),
      shiftPagiOut: formatTime(form.shifts.pagiOutJam, form.shifts.pagiOutMenit),
      shiftSiangIn: formatTime(form.shifts.siangInJam, form.shifts.siangInMenit),
      shiftSiangOut: formatTime(form.shifts.siangOutJam, form.shifts.siangOutMenit),
      shiftMalamIn: formatTime(form.shifts.malamInJam, form.shifts.malamInMenit),
      shiftMalamOut: formatTime(form.shifts.malamOutJam, form.shifts.malamOutMenit),
      shiftStaffIn: formatTime(form.shifts.staffInJam, form.shifts.staffInMenit),
      shiftStaffOut: formatTime(form.shifts.staffOutJam, form.shifts.staffOutMenit),
      shiftChiefIn: formatTime(form.shifts.chiefInJam, form.shifts.chiefInMenit),
      shiftChiefOut: formatTime(form.shifts.chiefOutJam, form.shifts.chiefOutMenit),
    };
  };

  const handleOpenTambah = () => {
    setFormError(null);
    setTambahForm(createInitialFormValues());
    setIsTambahModalOpen(true);
  };

  const handleStartEdit = (site: Site) => {
    setFormError(null);
    setEditingSite(site);
    setEditForm(createInitialFormValues(site));
    setActiveView('EDIT');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTambah = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!tambahForm.name.trim()) {
      setFormError('Nama Area / Site wajib diisi.');
      return;
    }
    if (!tambahForm.address.trim()) {
      setFormError('Alamat lokasi wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildPayloadFromForm(tambahForm);
      const created = await onCreateSite(payload);
      setIsTambahModalOpen(false);
      setSuccessToast(`Area "${created.name || payload.name}" berhasil disimpan ke database.`);
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message || err?.message || 'Gagal menyimpan data area ke server.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setFormError(null);
    if (!editForm.name.trim()) {
      setFormError('Nama Area / Site wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildPayloadFromForm(editForm);
      const updated = await onUpdateSite(editingSite.id, payload);
      setActiveView('LIST');
      setEditingSite(null);
      setSuccessToast(`Perubahan area "${updated.name || payload.name}" berhasil disimpan.`);
    } catch (err: any) {
      setFormError(
        err?.response?.data?.message || err?.message || 'Gagal memperbarui data area.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setDeleteError('Verifikasi Password Admin wajib diisi.');
      return;
    }
    if (!deleteTarget) return;

    setIsSubmitting(true);
    setDeleteError(null);
    try {
      await authApi.verifyPassword(adminPassword);
      await onDeleteSite(deleteTarget.id);
      setSuccessToast(`Area "${deleteTarget.name}" berhasil dinonaktifkan.`);
      setDeleteTarget(null);
      setAdminPassword('');
    } catch (err: any) {
      setDeleteError(
        err?.response?.data?.message || err?.message || 'Password tidak valid atau gagal menonaktifkan area.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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

      {/* VIEW 1: LIST TABLE */}
      {activeView === 'LIST' && (
        <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] p-4 sm:p-5 space-y-4">
          {/* Header + Actions */}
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
                Data Induk Area &amp; Site ({counts.total} total, {counts.active} aktif, {counts.inactive} nonaktif)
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
                  placeholder="Cari nama, kode, kota, PIC..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full min-h-[44px] bg-[#111113] border border-[#2E2E32] rounded-[10px] pl-9 pr-9 py-2 text-xs text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition"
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

              {/* Status Filter Segmented Controls */}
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
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition ${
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
                <button
                  type="button"
                  onClick={handleOpenTambah}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] active:scale-[0.99] text-[#0B0B0D] text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Tambah Area</span>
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
                    ? 'Tambahkan fasilitas pertama untuk mulai menentukan titik geofence, kontak PIC, dan jadwal shift.'
                    : 'Ubah kata kunci pencarian atau pilih filter Semua Status untuk menampilkan area lain.'}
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
                    <button
                      type="button"
                      onClick={handleOpenTambah}
                      className="min-h-[44px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Area Pertama</span>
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
                    <tr className="border-b border-[#2E2E32] bg-[#141417] text-[#A1A1A6] font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Area &amp; Tipe Fasilitas</th>
                      <th className="py-3 px-4">Alamat &amp; PIC</th>
                      <th className="py-3 px-4 text-center">Radius</th>
                      <th className="py-3 px-4 text-center">Pos / Personil</th>
                      <th className="py-3 px-4 text-center w-28">Status</th>
                      {canManage && <th className="py-3 px-4 text-center w-28">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E2E32]/70">
                    {paginatedSites.map((site, idx) => {
                      const cpCount = checkpointsCount[site.id] || 0;
                      const empCount = personnelCount[site.id] || 0;
                      const isSiteActive = site.isActive !== false;

                      return (
                        <tr key={site.id} className="hover:bg-[#242428]/55 transition-colors">
                          <td className="py-3.5 px-4 text-center text-[#A1A1A6] font-mono tabular-nums">
                            {(safePage - 1) * pageSize + idx + 1}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#F5F5F7] text-[13px]">{site.name}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                              {site.code && (
                                <span className="font-mono bg-[#242428] border border-[#2E2E32] px-1.5 py-0.5 rounded text-[#F5F5F7]">
                                  {site.code}
                                </span>
                              )}
                              <span className="bg-[#D4A84B]/10 border border-[#D4A84B]/25 text-[#D4A84B] px-2 py-0.5 rounded font-medium">
                                {site.facilityType || 'Kantor'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[#F5F5F7]">
                            <div className="line-clamp-1">{site.address || '-'}</div>
                            <div className="text-[11px] text-[#A1A1A6] mt-1">
                              {site.city || 'Indonesia'}
                              {site.picName ? ` • PIC: ${site.picName}` : ''}
                              {site.picPhone ? ` (${site.picPhone})` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono tabular-nums font-semibold text-[#D4A84B]">
                            {site.geofenceRadiusMeters || 100}m
                          </td>
                          <td className="py-3.5 px-4 text-center tabular-nums">
                            <span className="font-semibold text-[#F5F5F7]">{cpCount}</span>
                            <span className="text-[#A1A1A6]"> pos / </span>
                            <span className="font-semibold text-[#F5F5F7]">{empCount}</span>
                            <span className="text-[#A1A1A6]"> org</span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                isSiteActive
                                  ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                                  : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isSiteActive ? 'bg-[#34C759]' : 'bg-[#6B6B70]'
                                }`}
                              />
                              {isSiteActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          {canManage && (
                            <td className="py-3.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEdit(site)}
                                  aria-label={`Edit ${site.name}`}
                                  title="Edit Area"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#242428] hover:bg-[#2E2E32] text-[#D4A84B] border border-[#2E2E32] hover:border-[#D4A84B]/50 transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTarget(site);
                                    setAdminPassword('');
                                    setDeleteError(null);
                                  }}
                                  aria-label={`Hapus ${site.name}`}
                                  title="Nonaktifkan / Hapus Area"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 text-[#FF3B30] border border-[#FF3B30]/25 transition"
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

              {/* Mobile Card List (Zero Horizontal Overflow) */}
              <div className="md:hidden space-y-3">
                {paginatedSites.map((site) => {
                  const cpCount = checkpointsCount[site.id] || 0;
                  const empCount = personnelCount[site.id] || 0;
                  const isSiteActive = site.isActive !== false;

                  return (
                    <div
                      key={site.id}
                      className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-4 space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#F5F5F7] break-words">{site.name}</h3>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
                            {site.code && (
                              <span className="font-mono bg-[#242428] border border-[#2E2E32] px-1.5 py-0.5 rounded text-[#F5F5F7]">
                                {site.code}
                              </span>
                            )}
                            <span className="bg-[#D4A84B]/10 border border-[#D4A84B]/25 text-[#D4A84B] px-2 py-0.5 rounded font-medium">
                              {site.facilityType || 'Kantor'}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                            isSiteActive
                              ? 'bg-[#34C759]/10 text-[#34C759] border-[#34C759]/30'
                              : 'bg-[#242428] text-[#A1A1A6] border-[#2E2E32]'
                          }`}
                        >
                          {isSiteActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>

                      <div className="space-y-1 text-[#A1A1A6]">
                        <p className="text-[#F5F5F7]">{site.address || '-'}</p>
                        <p>
                          {site.city || 'Indonesia'}
                          {site.picName ? ` • PIC: ${site.picName}` : ''}
                          {site.picPhone ? ` (${site.picPhone})` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#2E2E32]">
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="font-mono font-semibold text-[#D4A84B]">
                            Radius {site.geofenceRadiusMeters || 100}m
                          </span>
                          <span className="text-[#A1A1A6]">
                            <strong className="text-[#F5F5F7]">{cpCount}</strong> pos /{' '}
                            <strong className="text-[#F5F5F7]">{empCount}</strong> org
                          </span>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(site)}
                              aria-label={`Edit ${site.name}`}
                              className="min-h-[44px] px-3 rounded-lg bg-[#242428] border border-[#2E2E32] text-[#D4A84B] font-semibold inline-flex items-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(site);
                                setAdminPassword('');
                                setDeleteError(null);
                              }}
                              aria-label={`Hapus ${site.name}`}
                              className="min-h-[44px] px-3 rounded-lg bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] font-semibold inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hapus</span>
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
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-[#2E2E32] bg-[#111113] text-[#F5F5F7] disabled:opacity-40 hover:border-[#D4A84B]/50 transition"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={`min-w-[36px] min-h-[36px] px-2 flex items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition ${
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
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-[#2E2E32] bg-[#111113] text-[#F5F5F7] disabled:opacity-40 hover:border-[#D4A84B]/50 transition"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: EDIT AREA */}
      {activeView === 'EDIT' && editingSite && (
        <div className="animate-surface-enter rounded-[10px] border border-[#2E2E32] border-t-[#D4A84B]/40 bg-[#1A1A1D] p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E32] pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B]/15 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B] shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-[#F5F5F7] truncate">
                  Edit Area / Site: {editingSite.name}
                </h2>
                <p className="text-xs text-[#A1A1A6] mt-0.5">
                  Perbarui profil fasilitas, koordinat GPS geofence, kontak PIC, dan jadwal shift operasional
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveView('LIST');
                setEditingSite(null);
              }}
              className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Kembali ke Daftar</span>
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

          <form onSubmit={handleSaveEdit} className="space-y-5">
            <AreaFormFields form={editForm} setForm={setEditForm} mode="edit" />

            <div className="flex flex-wrap justify-end gap-2.5 pt-4 border-t border-[#2E2E32]">
              <button
                type="button"
                onClick={() => {
                  setActiveView('LIST');
                  setEditingSite(null);
                }}
                className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] px-5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Perubahan</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 1: TAMBAH AREA */}
      {isTambahModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-tambah-area-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-hidden"
        >
          <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] border-t-[#D4A84B]/40 rounded-[12px] max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[#2E2E32] flex items-center justify-between gap-3 bg-[#141417]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B] text-[#0B0B0D] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="modal-tambah-area-title"
                    className="font-semibold text-base sm:text-lg text-[#F5F5F7] truncate"
                  >
                    Tambah Area / Site Baru
                  </h3>
                  <p className="text-xs text-[#A1A1A6] truncate">
                    Lengkapi profil fasilitas, koordinat GPS geofence, PIC, dan jadwal shift
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup modal tambah area"
                onClick={() => !isSubmitting && setIsTambahModalOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[10px] bg-[#242428] border border-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7] transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveTambah} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {formError && (
                <div
                  role="alert"
                  className="bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-[#FF3B30] px-4 py-3 rounded-[10px] text-xs font-medium"
                >
                  {formError}
                </div>
              )}

              <AreaFormFields form={tambahForm} setForm={setTambahForm} mode="create" />

              <div className="flex flex-wrap justify-end items-center gap-2.5 pt-4 border-t border-[#2E2E32]">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsTambahModalOpen(false)}
                  className="min-h-[44px] px-5 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[44px] px-5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] disabled:opacity-60 text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Area</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: KONFIRMASI NONAKTIFKAN / HAPUS AREA */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-hapus-area-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="animate-surface-enter bg-[#1A1A1D] rounded-[12px] max-w-md w-full shadow-2xl border border-[#2E2E32] overflow-hidden">
            <div className="bg-[#FF3B30]/15 border-b border-[#FF3B30]/30 text-[#FF3B30] px-5 py-3.5 flex items-center justify-between">
              <h3 id="modal-hapus-area-title" className="font-semibold text-sm flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                <span>Konfirmasi Nonaktifkan Area</span>
              </h3>
              <button
                type="button"
                aria-label="Tutup modal konfirmasi hapus"
                onClick={() => !isSubmitting && setDeleteTarget(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="p-5 space-y-4">
              <div className="bg-[#FF3B30]/10 border border-[#FF3B30]/25 text-[#F5F5F7] p-3.5 rounded-[10px] text-xs space-y-1.5">
                <div className="font-semibold text-[#FF3B30] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Peringatan Keamanan Data</span>
                </div>
                <p className="text-[#A1A1A6] leading-relaxed">
                  Anda akan menonaktifkan area{' '}
                  <strong className="text-[#F5F5F7]">{deleteTarget.name}</strong>. Seluruh akses
                  absensi aktif di lokasi terkait akan dihentikan hingga diaktifkan kembali.
                </p>
              </div>

              <div>
                <label htmlFor="delete-admin-password" className={LABEL_CLASS}>
                  Verifikasi Password Admin <span className="text-[#FF3B30]">*</span>
                </label>
                <input
                  id="delete-admin-password"
                  type="password"
                  required
                  autoFocus
                  placeholder="Masukkan password akun admin Anda"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    setDeleteError(null);
                  }}
                  className={INPUT_CLASS}
                />
                {deleteError && (
                  <p role="alert" className="text-[11px] text-[#FF3B30] font-medium mt-1.5">
                    {deleteError}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#2E2E32]">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] text-xs font-semibold text-[#F5F5F7] transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[#FF3B30] hover:bg-[#E0352B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Memverifikasi...</span>
                    </>
                  ) : (
                    <span>Nonaktifkan Area</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
