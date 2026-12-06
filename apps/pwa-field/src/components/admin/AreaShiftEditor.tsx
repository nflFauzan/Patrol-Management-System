import React from 'react';
import type { SiteRoleOption, SiteShift } from '@patrol/types';
import { Clock, Plus, Trash2, Users } from 'lucide-react';

interface AreaShiftEditorProps {
  shifts: SiteShift[];
  onChange: (shifts: SiteShift[]) => void;
  roleOptions: SiteRoleOption[];
}

export const DEFAULT_DYNAMIC_SHIFTS: SiteShift[] = [
  { name: 'Shift Pagi', startTime: '07:00:00', endTime: '15:00:00', targetRoles: [], sortOrder: 0 },
  { name: 'Shift Siang', startTime: '15:00:00', endTime: '23:00:00', targetRoles: [], sortOrder: 1 },
  { name: 'Shift Malam', startTime: '23:00:00', endTime: '07:00:00', targetRoles: [], sortOrder: 2 },
];

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

const FALLBACK_ROLES: SiteRoleOption[] = [
  { code: 'SECURITY_OFFICER', name: 'Security Officer' },
  { code: 'CLEANER', name: 'Cleaning Service' },
  { code: 'DRIVER', name: 'Driver Logistik' },
  { code: 'STAFF', name: 'Staff Operasional' },
  { code: 'SITE_SUPERVISOR', name: 'Supervisor / Danru' },
];

function parseTime(timeStr?: string): { jam: string; menit: string } {
  if (!timeStr) return { jam: '07', menit: '00' };
  const parts = timeStr.split(':');
  const jam = (parts[0] || '07').padStart(2, '0');
  const m = parseInt(parts[1] || '00', 10);
  const roundedM = Math.floor((Number.isFinite(m) ? m : 0) / 5) * 5;
  return { jam, menit: String(roundedM).padStart(2, '0') };
}

function formatTime(jam: string, menit: string): string {
  return `${jam}:${menit}:00`;
}

export const AreaShiftEditor: React.FC<AreaShiftEditorProps> = ({
  shifts,
  onChange,
  roleOptions,
}) => {
  const mergedRoles = React.useMemo(() => {
    const map = new Map<string, SiteRoleOption>();
    FALLBACK_ROLES.forEach((r) => map.set(r.code, r));
    roleOptions.forEach((r) => {
      if (r.code) map.set(r.code, r);
    });
    return Array.from(map.values());
  }, [roleOptions]);

  const updateShift = (index: number, patch: Partial<SiteShift>) => {
    const next = shifts.map((s, i) => (i === index ? { ...s, ...patch } : s));
    onChange(next);
  };

  const handleAddShift = () => {
    onChange([
      ...shifts,
      {
        name: `Shift Khusus ${shifts.length + 1}`,
        startTime: '08:00:00',
        endTime: '17:00:00',
        targetRoles: [],
        sortOrder: shifts.length,
      },
    ]);
  };

  const handleRemoveShift = (index: number) => {
    if (shifts.length <= 1) return;
    onChange(shifts.filter((_, i) => i !== index));
  };

  const toggleRole = (index: number, roleCode: string) => {
    const current = shifts[index]?.targetRoles || [];
    const exists = current.includes(roleCode);
    const updated = exists ? current.filter((c) => c !== roleCode) : [...current, roleCode];
    updateShift(index, { targetRoles: updated });
  };

  return (
    <section className="rounded-[12px] border border-[#2E2E32] bg-[#1A1A1D] p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E32] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B]/10 border border-[#D4A84B]/25 flex items-center justify-center text-[#D4A84B]">
            <Clock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[#F5F5F7]">
              Pengaturan Jam Kerja Shift Operasional
            </h2>
            <p className="text-xs text-[#A1A1A6]">
              Bawaan 3 shift standar. Anda dapat mengubah nama, jam, target role, atau menambah shift baru.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddShift}
          className="min-h-[40px] px-3.5 py-2 rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] border border-[#2E2E32] hover:border-[#D4A84B]/50 text-xs font-semibold text-[#D4A84B] inline-flex items-center gap-1.5 transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Tambah Shift</span>
        </button>
      </div>

      <div className="space-y-3">
        {shifts.map((shift, idx) => {
          const start = parseTime(shift.startTime);
          const end = parseTime(shift.endTime);
          const isAllRoles = !shift.targetRoles || shift.targetRoles.length === 0;

          return (
            <div
              key={shift.id || `shift-row-${idx}`}
              className="rounded-[10px] bg-[#111113] border border-[#2E2E32] p-4 space-y-3.5"
            >
              <div className="flex flex-col lg:flex-row lg:items-end gap-3.5">
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor={`shift-name-${idx}`}
                    className="block text-xs font-medium text-[#A1A1A6] mb-1.5"
                  >
                    Nama Shift <span className="text-[#FF3B30]">*</span>
                  </label>
                  <input
                    id={`shift-name-${idx}`}
                    type="text"
                    required
                    maxLength={80}
                    value={shift.name}
                    onChange={(e) => updateShift(idx, { name: e.target.value })}
                    placeholder="Contoh: Shift Pagi atau Shift CS Pagi"
                    className="w-full min-h-[44px] bg-[#1A1A1D] border border-[#2E2E32] rounded-[10px] px-3.5 py-2 text-[13px] text-[#F5F5F7] placeholder:text-[#6B6B70] focus:outline-none focus:border-[#D4A84B] focus:ring-2 focus:ring-[#D4A84B]/20 transition-colors"
                  />
                </div>

                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <span className="block text-xs font-medium text-[#A1A1A6] mb-1.5">Jam Masuk</span>
                    <div className="inline-flex items-center gap-1 min-h-[44px] bg-[#1A1A1D] border border-[#2E2E32] focus-within:border-[#D4A84B] rounded-[10px] px-3 py-1.5">
                      <select
                        aria-label={`Jam Masuk ${shift.name || `Shift ${idx + 1}`}`}
                        value={start.jam}
                        onChange={(e) =>
                          updateShift(idx, { startTime: formatTime(e.target.value, start.menit) })
                        }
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
                        aria-label={`Menit Masuk ${shift.name || `Shift ${idx + 1}`}`}
                        value={start.menit}
                        onChange={(e) =>
                          updateShift(idx, { startTime: formatTime(start.jam, e.target.value) })
                        }
                        className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7] bg-transparent focus:outline-none"
                      >
                        {MINUTES.map((m) => (
                          <option key={m} value={m} className="bg-[#1A1A1D] text-[#F5F5F7]">
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#A1A1A6] mb-1.5">Jam Pulang</span>
                    <div className="inline-flex items-center gap-1 min-h-[44px] bg-[#1A1A1D] border border-[#2E2E32] focus-within:border-[#D4A84B] rounded-[10px] px-3 py-1.5">
                      <select
                        aria-label={`Jam Pulang ${shift.name || `Shift ${idx + 1}`}`}
                        value={end.jam}
                        onChange={(e) =>
                          updateShift(idx, { endTime: formatTime(e.target.value, end.menit) })
                        }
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
                        aria-label={`Menit Pulang ${shift.name || `Shift ${idx + 1}`}`}
                        value={end.menit}
                        onChange={(e) =>
                          updateShift(idx, { endTime: formatTime(end.jam, e.target.value) })
                        }
                        className="text-xs font-mono tabular-nums font-semibold text-[#F5F5F7] bg-transparent focus:outline-none"
                      >
                        {MINUTES.map((m) => (
                          <option key={m} value={m} className="bg-[#1A1A1D] text-[#F5F5F7]">
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={shifts.length <= 1}
                    onClick={() => handleRemoveShift(idx)}
                    aria-label={`Hapus ${shift.name || `Shift ${idx + 1}`}`}
                    title={shifts.length <= 1 ? 'Minimal 1 shift harus dipertahankan' : 'Hapus shift ini'}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] bg-[#FF3B30]/10 hover:bg-[#FF3B30]/20 disabled:opacity-35 text-[#FF3B30] border border-[#FF3B30]/25 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Target Role Filter */}
              <div className="pt-2.5 border-t border-[#2E2E32]/70 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#A1A1A6] inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#D4A84B]" aria-hidden="true" />
                    <span>Berlaku untuk Role</span>
                  </span>

                  <div className="inline-flex bg-[#1A1A1D] border border-[#2E2E32] rounded-lg p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => updateShift(idx, { targetRoles: [] })}
                      className={`min-h-[32px] px-3 rounded-md text-xs font-medium transition-colors ${
                        isAllRoles
                          ? 'bg-[#D4A84B] text-[#0B0B0D]'
                          : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                      }`}
                    >
                      Semua Role
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isAllRoles) {
                          const firstCode = mergedRoles[0]?.code || 'SECURITY_OFFICER';
                          updateShift(idx, { targetRoles: [firstCode] });
                        }
                      }}
                      className={`min-h-[32px] px-3 rounded-md text-xs font-medium transition-colors ${
                        !isAllRoles
                          ? 'bg-[#242428] text-[#D4A84B] border border-[#D4A84B]/30'
                          : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                      }`}
                    >
                      Role Tertentu
                    </button>
                  </div>
                </div>

                {!isAllRoles && (
                  <div className="flex flex-wrap gap-2">
                    {mergedRoles.map((r) => {
                      const active = shift.targetRoles.includes(r.code);
                      return (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => toggleRole(idx, r.code)}
                          className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-[#D4A84B]/15 text-[#D4A84B] border-[#D4A84B]/45'
                              : 'bg-[#1A1A1D] text-[#A1A1A6] border-[#2E2E32] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
