import React, { useEffect, useMemo, useState } from 'react';
import type { Site, User } from '@patrol/types';
import { Check, Printer, ShieldCheck, X } from 'lucide-react';
import { QrCodeSvg } from '../QrCodeSvg';
import { EmployeeAvatar } from './EmployeeAvatar';
import {
  getDivisionMeta,
  getRoleLabel,
  getSecurityRankLabel,
  resolveUserSiteLabels,
} from './employeeConstants';

export type IdCardThemeKey = 'obsidian_gold' | 'midnight_navy' | 'emerald_tech' | 'crimson_guard' | 'classic_light';

interface EmployeeIdCardModalProps {
  isOpen: boolean;
  users: User[];
  sites: Site[];
  onClose: () => void;
}

const CARD_THEMES: Record<
  IdCardThemeKey,
  {
    name: string;
    swatchClass: string;
    frontBg: string;
    backBg: string;
    accentBorder: string;
    accentBar: string;
    badgeClass: string;
    textPrimary: string;
    textSecondary: string;
  }
> = {
  obsidian_gold: {
    name: 'Obsidian Gold',
    swatchClass: 'bg-[#1A1A1D] text-[#D4A84B] border-[#D4A84B]/50',
    frontBg: 'bg-[#0B0B0D]',
    backBg: 'bg-[#111113]',
    accentBorder: 'border-[#D4A84B]',
    accentBar: 'bg-[#D4A84B]',
    badgeClass: 'bg-[#D4A84B]/15 text-[#D4A84B] border-[#D4A84B]/40',
    textPrimary: 'text-[#F5F5F7]',
    textSecondary: 'text-[#A1A1A6]',
  },
  midnight_navy: {
    name: 'Midnight Navy',
    swatchClass: 'bg-slate-900 text-sky-300 border-sky-500/40',
    frontBg: 'bg-slate-950',
    backBg: 'bg-slate-900',
    accentBorder: 'border-sky-500',
    accentBar: 'bg-sky-500',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    textPrimary: 'text-white',
    textSecondary: 'text-slate-300',
  },
  emerald_tech: {
    name: 'Emerald Ops',
    swatchClass: 'bg-emerald-950 text-emerald-300 border-emerald-500/40',
    frontBg: 'bg-zinc-950',
    backBg: 'bg-emerald-950',
    accentBorder: 'border-emerald-400',
    accentBar: 'bg-emerald-500',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    textPrimary: 'text-white',
    textSecondary: 'text-emerald-200',
  },
  crimson_guard: {
    name: 'Crimson Guard',
    swatchClass: 'bg-rose-950 text-rose-200 border-rose-500/40',
    frontBg: 'bg-stone-950',
    backBg: 'bg-rose-950',
    accentBorder: 'border-rose-500',
    accentBar: 'bg-rose-600',
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
    textPrimary: 'text-white',
    textSecondary: 'text-rose-200',
  },
  classic_light: {
    name: 'Classic Light',
    swatchClass: 'bg-slate-100 text-slate-900 border-slate-300',
    frontBg: 'bg-white',
    backBg: 'bg-slate-50',
    accentBorder: 'border-slate-900',
    accentBar: 'bg-slate-900',
    badgeClass: 'bg-slate-200 text-slate-900 border-slate-400',
    textPrimary: 'text-slate-900',
    textSecondary: 'text-slate-600',
  },
};

export const EmployeeIdCardModal: React.FC<EmployeeIdCardModalProps> = ({
  isOpen,
  users,
  sites,
  onClose,
}) => {
  const [selectedTheme, setSelectedTheme] = useState<IdCardThemeKey>('obsidian_gold');

  const siteLookup = useMemo(() => {
    const map = new Map<string, string>();
    sites.forEach((s) => map.set(s.id, s.name));
    return map;
  }, [sites]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || users.length === 0) return null;

  const theme = CARD_THEMES[selectedTheme];

  return (
    <>
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-employee-cards,
          #printable-employee-cards * {
            visibility: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #printable-employee-cards {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: #FFFFFF !important;
            padding: 12px !important;
            margin: 0 !important;
          }
          .employee-id-card-pair {
            break-inside: avoid;
            page-break-inside: avoid;
            margin-bottom: 20px;
          }
        }
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="id-card-modal-title"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:p-0 print:bg-white"
      >
        <div className="animate-surface-enter bg-[#1A1A1D] border border-[#2E2E32] rounded-[16px] max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-5 my-auto print:shadow-none print:border-none print:p-0 print:max-w-none print:bg-white">
          {/* Header (hidden on print) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E2E32] pb-4 print:hidden">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-[10px] bg-[#D4A84B]/15 border border-[#D4A84B]/30 flex items-center justify-center text-[#D4A84B]">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="id-card-modal-title" className="text-sm sm:text-base font-bold text-[#F5F5F7]">
                  Cetak Kartu Tanda Anggota (ID Card)
                </h2>
                <p className="text-xs text-[#A1A1A6]">
                  {users.length > 1
                    ? `Pratinjau ${users.length} kartu karyawan (Depan & Belakang)`
                    : 'Pratinjau kartu resmi sisi depan dan belakang siap cetak'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[40px] px-4 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-[#0B0B0D] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Cetak / Simpan PDF</span>
              </button>
              <button
                type="button"
                aria-label="Tutup modal ID card"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] rounded-[10px] bg-[#242428] hover:bg-[#2E2E32] text-[#A1A1A6] hover:text-[#F5F5F7] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Theme Presets (hidden on print) */}
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <span className="text-xs font-medium text-[#A1A1A6] mr-1">Tema Kartu:</span>
            {(Object.keys(CARD_THEMES) as IdCardThemeKey[]).map((key) => {
              const item = CARD_THEMES[key];
              const active = selectedTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedTheme(key)}
                  className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    item.swatchClass
                  } ${active ? 'ring-2 ring-[#D4A84B] ring-offset-2 ring-offset-[#1A1A1D]' : 'opacity-80 hover:opacity-100'}`}
                >
                  {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>

          {/* Printable Area */}
          <div
            id="printable-employee-cards"
            className="max-h-[65vh] overflow-y-auto space-y-6 pr-1 print:max-h-none print:overflow-visible"
          >
            {users.map((emp) => {
              const qrToken = `USER-${emp.id.substring(0, 8).toUpperCase()}`;
              const siteLabels = resolveUserSiteLabels(emp, siteLookup);
              const primaryArea = siteLabels[0] || emp.siteName || 'Kantor Pusat';
              const divMeta = getDivisionMeta(emp.division);

              return (
                <div
                  key={emp.id}
                  className="employee-id-card-pair flex flex-wrap justify-center gap-5 p-4 rounded-[12px] bg-[#111113] border border-[#2E2E32] print:bg-white print:border-slate-200"
                >
                  {/* FRONT CARD (CR80 Vertical Proportion ~240x380) */}
                  <div
                    className={`w-[244px] h-[386px] rounded-[14px] border-2 ${theme.accentBorder} ${theme.frontBg} overflow-hidden flex flex-col justify-between shadow-lg relative`}
                  >
                    <div className={`h-2 w-full ${theme.accentBar}`} />

                    <div className="px-4 pt-3 text-center space-y-2.5 flex-1 flex flex-col items-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <img
                          src="/logo-ps.png"
                          alt="Logo perusahaan"
                          className="w-6 h-6 rounded object-contain bg-white/90 p-0.5"
                        />
                        <span className={`text-[10px] font-bold tracking-wide ${theme.textPrimary}`}>
                          PT BERDIKARI MAJU SELARAS
                        </span>
                      </div>

                      <div className={`p-1 rounded-[16px] border-2 ${theme.accentBorder}`}>
                        <EmployeeAvatar
                          avatarUrl={emp.avatarUrl}
                          fullName={emp.fullName}
                          division={emp.division}
                          size="xl"
                          className="w-24 h-24 rounded-[12px]"
                        />
                      </div>

                      <div className="space-y-1 w-full">
                        <p className={`text-sm font-bold leading-tight line-clamp-2 ${theme.textPrimary}`}>
                          {emp.fullName}
                        </p>
                        <p className={`text-[11px] font-mono ${theme.textSecondary}`}>
                          @{emp.username}
                        </p>
                      </div>

                      <div className="flex flex-wrap justify-center gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${theme.badgeClass}`}
                        >
                          {divMeta.label}
                        </span>
                        {emp.division === 'SECURITY' && emp.securityRank && (
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${theme.badgeClass}`}
                          >
                            {getSecurityRankLabel(emp.securityRank)}
                          </span>
                        )}
                      </div>

                      <div className="w-full pt-2 mt-auto border-t border-white/10 text-[10px] space-y-0.5">
                        <p className={theme.textSecondary}>{getRoleLabel(emp.role)}</p>
                        <p className={`font-semibold truncate ${theme.textPrimary}`}>
                          {primaryArea}
                        </p>
                      </div>
                    </div>

                    <div className={`px-4 py-2 text-center text-[9px] font-mono ${theme.accentBar} ${selectedTheme === 'classic_light' ? 'text-white' : 'text-[#0B0B0D] font-bold'}`}>
                      ID: {qrToken}
                    </div>
                  </div>

                  {/* BACK CARD */}
                  <div
                    className={`w-[244px] h-[386px] rounded-[14px] border-2 ${theme.accentBorder} ${theme.backBg} overflow-hidden flex flex-col justify-between shadow-lg p-4`}
                  >
                    <div className="text-center space-y-1">
                      <p className={`text-[11px] font-bold ${theme.textPrimary}`}>
                        KARTU IDENTITAS OPERASIONAL
                      </p>
                      <p className={`text-[10px] ${theme.textSecondary}`}>
                        PT Berdikari Maju Selaras
                      </p>
                    </div>

                    <div className="bg-white p-2.5 rounded-[12px] mx-auto shadow-sm border border-slate-200 flex flex-col items-center gap-1">
                      <QrCodeSvg value={qrToken} size={132} />
                      <span className="text-[10px] font-mono font-bold text-slate-900">
                        {qrToken}
                      </span>
                    </div>

                    <div className={`text-[10px] leading-relaxed space-y-1.5 ${theme.textSecondary}`}>
                      <p>1. Kartu ini wajib dikenakan selama bertugas di area operasional.</p>
                      <p>2. Dilarang memindahtangankan kartu kepada pihak yang tidak berwenang.</p>
                      <p>3. Apabila menemukan kartu ini, harap kembalikan ke pos keamanan atau HRD.</p>
                    </div>

                    <div className={`pt-2 border-t border-white/10 text-center text-[10px] ${theme.textSecondary}`}>
                      Status:{' '}
                      <strong className={theme.textPrimary}>
                        {emp.isActive !== false ? 'AKTIF BERTUGAS' : 'NONAKTIF'}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
