'use client';

import React, { useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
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
  ChevronDown,
  Phone,
  UserCheck,
  Radar,
  Loader2,
} from 'lucide-react';
import { SurfaceCard } from './ui/SurfaceCard';
import { SkeuomorphicButton } from './ui/SkeuomorphicButton';
import { InsetInput } from './ui/InsetInput';
import { StatusBadge } from './ui/StatusBadge';

const AreaLeafletMap = dynamic(() => import('./AreaLeafletMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[280px] bg-slate-100 flex items-center justify-center text-slate-400 text-xs rounded-xl border border-slate-200">
      <span>Memuat Peta Interaktif Leaflet...</span>
    </div>
  ),
});

export interface AreaSiteData {
  id: string;
  name: string;
  code?: string;
  description?: string | null;
  address?: string;
  city?: string;
  facilityType?: string | null;
  picName?: string | null;
  picPhone?: string | null;
  operationalHours?: string | null;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  isActive?: boolean;
  shiftPagiIn: string;
  shiftPagiOut: string;
  shiftSiangIn: string;
  shiftSiangOut: string;
  shiftMalamIn: string;
  shiftMalamOut: string;
  shiftStaffIn: string;
  shiftStaffOut: string;
  shiftChiefIn: string;
  shiftChiefOut: string;
}

interface AreaManagementViewProps {
  sites: AreaSiteData[];
  onAddSite: (site: AreaSiteData) => Promise<void> | void;
  onUpdateSite: (site: AreaSiteData) => Promise<void> | void;
  onDeleteSite: (siteId: string) => Promise<void> | void;
  checkpointsCount?: Record<string, number>;
  personnelCount?: Record<string, number>;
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
  isActive: boolean;
  shifts: ShiftFormValues;
}

function parseTime(timeStr?: string): { jam: string; menit: string } {
  if (!timeStr) return { jam: '00', menit: '00' };
  const parts = timeStr.split(':');
  const jam = (parts[0] || '00').padStart(2, '0');
  const m = parseInt(parts[1] || '00', 10);
  const roundedM = Math.floor(m / 5) * 5;
  return { jam, menit: String(roundedM).padStart(2, '0') };
}

function formatTime(jam: string, menit: string): string {
  return `${jam}:${menit}:00`;
}

function createInitialFormValues(site?: AreaSiteData | null): SiteFormValues {
  const pIn = parseTime(site?.shiftPagiIn || '07:00');
  const pOut = parseTime(site?.shiftPagiOut || '15:00');
  const sIn = parseTime(site?.shiftSiangIn || '15:00');
  const sOut = parseTime(site?.shiftSiangOut || '23:00');
  const mIn = parseTime(site?.shiftMalamIn || '23:00');
  const mOut = parseTime(site?.shiftMalamOut || '07:00');
  const stIn = parseTime(site?.shiftStaffIn || '08:00');
  const stOut = parseTime(site?.shiftStaffOut || '17:00');
  const chIn = parseTime(site?.shiftChiefIn || '08:00');
  const chOut = parseTime(site?.shiftChiefOut || '17:00');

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
    geofenceRadiusMeters: site?.geofenceRadiusMeters || 100,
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

const GLASS_CARD_CLASS =
  'rounded-2xl border border-white/75 bg-white/65 backdrop-blur-lg p-5 space-y-4 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.85)]';

const GLASS_INPUT_CLASS =
  'w-full bg-white/80 backdrop-blur-sm border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-[13px] font-sans text-slate-900 placeholder:text-slate-400 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] focus:bg-white focus:outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-500/15 transition';

const GLASS_LABEL_CLASS = 'block text-xs font-semibold text-slate-700 mb-1.5 tracking-tight';

function TimeSelector({
  jam,
  menit,
  onChangeJam,
  onChangeMenit,
}: {
  jam: string;
  menit: string;
  onChangeJam: (v: string) => void;
  onChangeMenit: (v: string) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 bg-white/85 backdrop-blur-sm border border-slate-200/80 rounded-xl px-2.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
      <select
        value={jam}
        onChange={(e) => onChangeJam(e.target.value)}
        className="text-xs font-mono tabular-nums font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="text-slate-400 font-mono font-bold">:</span>
      <select
        value={menit}
        onChange={(e) => onChangeMenit(e.target.value)}
        className="text-xs font-mono tabular-nums font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>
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
      {/* Section 1: Informasi Umum & Fasilitas */}
      <div className={GLASS_CARD_CLASS}>
        <div className="flex items-center space-x-2.5 text-slate-900 border-b border-slate-200/60 pb-2.5">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-700">
            <Building2 className="w-4 h-4" />
          </div>
          <span className="font-display text-sm font-semibold tracking-tight">
            Informasi Umum &amp; Tipe Fasilitas
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="md:col-span-2">
            <label className={GLASS_LABEL_CLASS}>
              Nama Area / Site <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Contoh: PT. Mall Jakarta atau Gudang Logistik C4"
              className={GLASS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>Kode Area</label>
            <input
              type="text"
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
              placeholder="Otomatis jika kosong"
              maxLength={20}
              className={`${GLASS_INPUT_CLASS} font-mono uppercase`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Tipe Fasilitas <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.facilityType}
              onChange={(e) => setForm((p) => ({ ...p, facilityType: e.target.value }))}
              className={`${GLASS_INPUT_CLASS} cursor-pointer font-medium`}
            >
              {FACILITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Kota / Wilayah <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              placeholder="Contoh: Jakarta Selatan"
              className={GLASS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>Status Operasional</label>
            <select
              value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
              onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.value === 'ACTIVE' }))}
              className={`${GLASS_INPUT_CLASS} cursor-pointer font-semibold`}
            >
              <option value="ACTIVE">Aktif Beroperasi</option>
              <option value="INACTIVE">Nonaktif</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Alamat / Lokasi Lengkap <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                required
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Jl. Jenderal Sudirman Kav. 10"
                className={`${GLASS_INPUT_CLASS} pl-9`}
              />
            </div>
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>Deskripsi (Opsional)</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Keterangan singkat zona/gedung"
              className={GLASS_INPUT_CLASS}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Kontak PIC & Jam Operasional */}
      <div className={GLASS_CARD_CLASS}>
        <div className="flex items-center space-x-2.5 text-slate-900 border-b border-slate-200/60 pb-2.5">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-700">
            <UserCheck className="w-4 h-4" />
          </div>
          <span className="font-display text-sm font-semibold tracking-tight">
            Kontak Penanggung Jawab (PIC) &amp; Operasional
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className={GLASS_LABEL_CLASS}>Nama PIC Area</label>
            <input
              type="text"
              value={form.picName}
              onChange={(e) => setForm((p) => ({ ...p, picName: e.target.value }))}
              placeholder="Contoh: Budi Santoso"
              className={GLASS_INPUT_CLASS}
            />
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>No. HP / WhatsApp PIC</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                value={form.picPhone}
                onChange={(e) => setForm((p) => ({ ...p, picPhone: e.target.value }))}
                placeholder="081234567890"
                className={`${GLASS_INPUT_CLASS} pl-9 font-mono tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>Jam Operasional Fasilitas</label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={form.operationalHours}
                onChange={(e) => setForm((p) => ({ ...p, operationalHours: e.target.value }))}
                placeholder="24 Jam (3 Shift)"
                className={`${GLASS_INPUT_CLASS} pl-9`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Peta Lokasi & Geofence */}
      <div className={GLASS_CARD_CLASS}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2.5">
          <div className="flex items-center space-x-2.5 text-slate-900">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-700">
              <Radar className="w-4 h-4" />
            </div>
            <span className="font-display text-sm font-semibold tracking-tight">
              Titik Koordinat GPS &amp; Radius Geofence
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            Cari alamat di peta atau klik/geser pin untuk menentukan koordinat
          </span>
        </div>

        <div className="border border-white/80 rounded-2xl overflow-hidden shadow-inner bg-white/85 p-2.5">
          <AreaLeafletMap
            latitude={form.latitude}
            longitude={form.longitude}
            onChangeLocation={(lat, lng) =>
              setForm((p) => ({ ...p, latitude: lat, longitude: lng }))
            }
            mode={mode}
            areaName={form.name || 'Area Baru'}
            geofenceRadius={form.geofenceRadiusMeters}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Latitude <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              required
              value={form.latitude}
              onChange={(e) =>
                setForm((p) => ({ ...p, latitude: parseFloat(e.target.value) || 0 }))
              }
              className={`${GLASS_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Longitude <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              required
              value={form.longitude}
              onChange={(e) =>
                setForm((p) => ({ ...p, longitude: parseFloat(e.target.value) || 0 }))
              }
              className={`${GLASS_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={GLASS_LABEL_CLASS}>
              Radius Geofence (meter) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={20}
              max={5000}
              required
              value={form.geofenceRadiusMeters}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  geofenceRadiusMeters: Math.min(5000, Math.max(20, parseInt(e.target.value, 10) || 100)),
                }))
              }
              className={`${GLASS_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>
      </div>

      {/* Section 4: Pengaturan Jam Shift Operasional */}
      <div className={GLASS_CARD_CLASS}>
        <div className="flex items-center space-x-2.5 text-slate-900 border-b border-slate-200/60 pb-2.5">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-700">
            <Clock className="w-4 h-4" />
          </div>
          <span className="font-display text-sm font-semibold tracking-tight">
            Pengaturan Jam Kerja Shift Operasional
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          {shiftRows.map((row) => (
            <div
              key={row.label}
              className="p-3 rounded-xl bg-white/75 backdrop-blur-sm border border-white/80 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.05)] flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-medium text-slate-700">{row.label}</span>
              <div className="flex items-center gap-1.5">
                <TimeSelector
                  jam={form.shifts[row.inJamKey]}
                  menit={form.shifts[row.inMenitKey]}
                  onChangeJam={(v) => updateShift(row.inJamKey, v)}
                  onChangeMenit={(v) => updateShift(row.inMenitKey, v)}
                />
                <span className="text-slate-400 font-mono font-bold">–</span>
                <TimeSelector
                  jam={form.shifts[row.outJamKey]}
                  menit={form.shifts[row.outMenitKey]}
                  onChangeJam={(v) => updateShift(row.outJamKey, v)}
                  onChangeMenit={(v) => updateShift(row.outMenitKey, v)}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export const AreaManagementView: React.FC<AreaManagementViewProps> = ({
  sites,
  onAddSite,
  onUpdateSite,
  onDeleteSite,
  checkpointsCount = {},
  personnelCount = {},
}) => {
  const [activeView, setActiveView] = useState<'LIST' | 'EDIT'>('LIST');
  const [isTambahModalOpen, setIsTambahModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AreaSiteData | null>(null);
  const [editingSite, setEditingSite] = useState<AreaSiteData | null>(null);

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

  const filteredSites = useMemo(() => {
    const q = searchTerm.toLowerCase();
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
  const paginatedSites = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSites.slice(start, start + pageSize);
  }, [filteredSites, currentPage, pageSize]);

  const buildPayloadFromForm = (form: SiteFormValues, id: string): AreaSiteData => ({
    id,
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
    geofenceRadiusMeters: form.geofenceRadiusMeters || 100,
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
  });

  const handleOpenTambah = () => {
    setFormError(null);
    setTambahForm(createInitialFormValues());
    setIsTambahModalOpen(true);
  };

  const handleStartEdit = (site: AreaSiteData) => {
    setFormError(null);
    setEditingSite(site);
    setEditForm(createInitialFormValues(site));
    setActiveView('EDIT');
  };

  const handleSaveTambah = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!tambahForm.name.trim()) {
      setFormError('Nama Area / Site wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildPayloadFromForm(tambahForm, `site-${Date.now()}`);
      await onAddSite(payload);
      setIsTambahModalOpen(false);
      setSuccessToast(`Data Area "${payload.name}" berhasil disimpan ke database!`);
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Gagal menyimpan data area ke server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSite) return;
    setFormError(null);

    setIsSubmitting(true);
    try {
      const payload = buildPayloadFromForm(editForm, editingSite.id);
      await onUpdateSite(payload);
      setActiveView('LIST');
      setEditingSite(null);
      setSuccessToast(`Perubahan data area "${payload.name}" berhasil disimpan!`);
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Gagal memperbarui data area.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPassword.trim()) {
      setDeleteError('Verifikasi Password Admin wajib diisi!');
      return;
    }
    if (!deleteTarget) return;

    setIsSubmitting(true);
    try {
      await onDeleteSite(deleteTarget.id);
      setSuccessToast(`Data area "${deleteTarget.name}" berhasil dinonaktifkan.`);
      setDeleteTarget(null);
      setAdminPassword('');
      setDeleteError(null);
    } catch (err: any) {
      setDeleteError(err?.response?.data?.message || err?.message || 'Gagal menghapus data area.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-4 font-sans">
      {successToast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs flex justify-between items-center shadow-sm">
          <span className="font-semibold flex items-center space-x-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>{successToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: LIST TABLE */}
      {activeView === 'LIST' && (
        <SurfaceCard variant="elevated" padding="md" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 tracking-tight">
                Daftar Area &amp; Fasilitas
              </h2>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Dashboard &gt; Data Induk &gt; Area &amp; Site ({sites.length} area terdaftar)
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2.5">
              <div className="w-48 sm:w-64">
                <InsetInput
                  type="text"
                  placeholder="Cari nama, kode, kota, PIC..."
                  icon={Search}
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-slate-50 hover:bg-white text-slate-700 text-xs font-semibold pl-3 pr-8 py-2 rounded-xl border border-slate-200/90 shadow-2xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="ACTIVE">Aktif Saja</option>
                  <option value="INACTIVE">Nonaktif</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" />
              </div>

              <SkeuomorphicButton variant="primary" size="md" icon={Plus} onClick={handleOpenTambah}>
                Tambah Area
              </SkeuomorphicButton>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/90 shadow-2xs bg-white">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold">
                  <th className="py-3 px-4 w-12 text-center uppercase tracking-wider">No</th>
                  <th className="py-3 px-4 uppercase tracking-wider">Area &amp; Tipe Fasilitas</th>
                  <th className="py-3 px-4 uppercase tracking-wider">Alamat &amp; PIC</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider">Radius</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider">Pos / Personil</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider w-24">Status</th>
                  <th className="py-3 px-4 text-center uppercase tracking-wider w-24">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedSites.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 italic">
                      Tidak ada data area yang cocok dengan filter/pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedSites.map((site, idx) => {
                    const cpCount = checkpointsCount[site.id] || 0;
                    const empCount = personnelCount[site.id] || 0;
                    const isSiteActive = site.isActive !== false;

                    return (
                      <tr key={site.id} className="hover:bg-slate-50/70 transition-colors duration-100">
                        <td className="py-3 px-4 text-center text-slate-500 font-mono">
                          {(currentPage - 1) * pageSize + idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{site.name}</div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                            {site.code && (
                              <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                                {site.code}
                              </span>
                            )}
                            <span className="bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded font-semibold">
                              {site.facilityType || 'Kantor'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div className="line-clamp-1">{site.address || '-'}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {site.city || 'Indonesia'}
                            {site.picName ? ` • PIC: ${site.picName}` : ''}
                            {site.picPhone ? ` (${site.picPhone})` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700">
                          {site.geofenceRadiusMeters || 100}m
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="font-bold text-slate-800">{cpCount}</span>
                          <span className="text-slate-400"> pos / </span>
                          <span className="font-bold text-slate-800">{empCount}</span>
                          <span className="text-slate-400"> org</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <StatusBadge
                            variant={isSiteActive ? 'success' : 'neutral'}
                            label={isSiteActive ? 'Aktif' : 'Nonaktif'}
                          />
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(site)}
                              className="p-1.5 rounded-lg text-sky-600 hover:text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 shadow-2xs transition cursor-pointer"
                              title="Edit Area"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(site);
                                setAdminPassword('');
                                setDeleteError(null);
                              }}
                              className="p-1.5 rounded-lg text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 shadow-2xs transition cursor-pointer"
                              title="Hapus Area"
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

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 pt-2">
            <div>
              Menampilkan {totalEntries === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, totalEntries)} dari {totalEntries} data
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                disabled={currentPage <= 1}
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
                    currentPage === pg
                      ? 'bg-sky-600 text-white shadow-skeuo-button-primary'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 shadow-2xs'
                  }`}
                >
                  {pg}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 transition shadow-2xs"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </SurfaceCard>
      )}

      {/* VIEW 2: EDIT AREA (Glassmorphic Surface) */}
      {activeView === 'EDIT' && editingSite && (
        <div className="relative rounded-3xl border border-white/75 bg-gradient-to-br from-white/75 via-sky-50/55 to-indigo-50/55 backdrop-blur-2xl p-6 space-y-5 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.16),inset_0_1px_0_rgba(255,255,255,0.9)]">
          <div className="flex items-center justify-between border-b border-white/70 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 tracking-tight flex items-center space-x-2.5">
                <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-700">
                  <MapPin className="w-4 h-4" />
                </span>
                <span>Edit Area / Site: {editingSite.name}</span>
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Perbarui profil fasilitas, koordinat GPS geofence, kontak PIC, dan jadwal shift operasional
              </p>
            </div>
            <SkeuomorphicButton
              variant="secondary"
              size="sm"
              type="button"
              onClick={() => setActiveView('LIST')}
            >
              Kembali ke Daftar
            </SkeuomorphicButton>
          </div>

          {formError && (
            <div className="bg-rose-50/90 backdrop-blur-sm border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-medium">
              {formError}
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-5">
            <AreaFormFields form={editForm} setForm={setEditForm} mode="edit" />

            <div className="flex justify-end space-x-2.5 pt-3 border-t border-white/70">
              <SkeuomorphicButton
                variant="secondary"
                size="md"
                type="button"
                onClick={() => setActiveView('LIST')}
              >
                Batal
              </SkeuomorphicButton>
              <SkeuomorphicButton variant="primary" size="md" type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Menyimpan...
                  </span>
                ) : (
                  'Simpan Perubahan'
                )}
              </SkeuomorphicButton>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 1: TAMBAH AREA (Glassmorphism) */}
      {isTambahModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md flex items-center justify-center p-4 overflow-hidden">
          {/* Ambient glow orbs behind frosted modal */}
          <div className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden">
            <div className="w-[460px] h-[460px] -translate-x-40 -translate-y-24 rounded-full bg-sky-400/25 blur-3xl" />
            <div className="w-[420px] h-[420px] translate-x-44 translate-y-28 rounded-full bg-indigo-400/20 blur-3xl" />
          </div>

          <div className="relative bg-white/75 backdrop-blur-2xl rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-[0_24px_64px_-12px_rgba(15,23,42,0.32),inset_0_1px_0_rgba(255,255,255,0.9)] border border-white/75 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/70 flex items-center justify-between bg-white/50 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-[0_6px_16px_rgba(2,132,199,0.35)]">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-lg text-slate-900 tracking-tight leading-snug">
                    Tambah Area / Site Baru
                  </h3>
                  <p className="text-xs text-slate-600">
                    Lengkapi informasi fasilitas, titik koordinat GPS geofence, kontak PIC, dan jadwal shift
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTambahModalOpen(false)}
                className="text-slate-500 hover:text-slate-900 p-2 rounded-xl bg-white/60 hover:bg-white border border-white/80 transition cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTambah} className="flex-1 overflow-y-auto p-6 space-y-5">
              {formError && (
                <div className="bg-rose-50/90 backdrop-blur-sm border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-medium">
                  {formError}
                </div>
              )}

              <AreaFormFields form={tambahForm} setForm={setTambahForm} mode="create" />

              <div className="flex justify-end items-center space-x-2.5 pt-4 border-t border-white/70">
                <SkeuomorphicButton
                  variant="secondary"
                  size="md"
                  type="button"
                  onClick={() => setIsTambahModalOpen(false)}
                >
                  Batal
                </SkeuomorphicButton>
                <SkeuomorphicButton variant="primary" size="md" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Menyimpan...
                    </span>
                  ) : (
                    'Simpan Area'
                  )}
                </SkeuomorphicButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: CONFIRM DELETE AREA */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-rose-600 text-white px-5 py-3.5 flex items-center justify-between">
              <h5 className="font-bold text-sm flex items-center space-x-2">
                <Trash2 className="w-4 h-4" />
                <span>Konfirmasi Nonaktifkan Area</span>
              </h5>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="text-white hover:opacity-80 font-bold text-lg"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="p-5 space-y-4">
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3.5 rounded-xl text-xs space-y-2">
                <div className="font-bold uppercase flex items-center space-x-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Peringatan</span>
                </div>
                <p>
                  Anda akan menonaktifkan area{' '}
                  <strong className="text-rose-900 font-extrabold">{deleteTarget.name}</strong>.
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
                <SkeuomorphicButton variant="danger" size="md" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Memproses...' : 'Nonaktifkan Area'}
                </SkeuomorphicButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
