'use client';

import React from 'react';
import {
  X,
  Pencil,
  Printer,
  MapPin,
  Clock,
  Phone,
  User as UserIcon,
  Banknote,
  ShieldCheck,
} from 'lucide-react';
import { UserItem } from '../../lib/DataContext';
import { PersonilAvatar } from './PersonilAvatar';
import { StatusBadge } from '../ui/StatusBadge';
import { SkeuomorphicButton } from '../ui/SkeuomorphicButton';

interface PersonilDetailModalProps {
  user: UserItem | null;
  onClose: () => void;
  onEdit: (user: UserItem) => void;
  onPrintIdCard: (user: UserItem) => void;
}

const formatCurrency = (val?: number) =>
  `Rp ${new Intl.NumberFormat('id-ID').format(Number(val || 0))}`;

const getDivisionLabel = (u: UserItem): string => {
  if (u.role === 'ADMIN_AREA') return 'Admin Area';
  if (u.division === 'CLEANING') return 'Cleaning Service';
  if (u.division === 'DRIVER') return 'Driver Logistik';
  if (u.division === 'STAFF') return 'Staf Kantor';
  return 'Security';
};

export const PersonilDetailModal: React.FC<PersonilDetailModalProps> = ({
  user,
  onClose,
  onEdit,
  onPrintIdCard,
}) => {
  if (!user) return null;

  const isActive = user.isActive !== false;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <ShieldCheck className="w-5 h-5 text-sky-400" />
            <h5 className="font-bold text-base">Detail Profil Personil</h5>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded-lg transition"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Profile Hero */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <PersonilAvatar
              photoUrl={user.photoUrl}
              fullName={user.fullName}
              division={user.division}
              size="xl"
            />
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h3 className="text-lg font-extrabold text-slate-900">{user.fullName}</h3>
                <StatusBadge
                  variant={isActive ? 'success' : 'danger'}
                  label={isActive ? 'Aktif' : 'Nonaktif'}
                />
              </div>
              <p className="text-slate-600 font-semibold">
                {getDivisionLabel(user)}
                {user.division === 'SECURITY' && user.securityRank
                  ? ` • ${user.securityRank}`
                  : ''}
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 pt-1 text-slate-500">
                <span className="inline-flex items-center space-x-1 font-mono font-semibold text-slate-700">
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>@{user.username}</span>
                </span>
                <span className="font-mono text-slate-500">NIK: {user.nik || '-'}</span>
                {user.phone && (
                  <span className="inline-flex items-center space-x-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{user.phone}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Penugasan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>Area Penempatan</span>
              </span>
              <p className="text-sm font-bold text-slate-800">{user.siteName || '-'}</p>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Jam Kerja Harian</span>
              </span>
              <p className="text-sm font-bold text-slate-800">
                {user.workingHoursPerDay || 8} Jam / Hari
              </p>
            </div>
          </div>

          {/* Rincian Gaji & Potongan */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center space-x-2">
              <Banknote className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-slate-800">Konfigurasi Gaji, Tunjangan & Potongan</span>
            </div>
            <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 bg-white">
              <div>
                <span className="text-[11px] text-slate-500 block">Gaji Pokok</span>
                <span className="font-bold text-slate-900">{formatCurrency(user.gajiPokok)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Tunjangan</span>
                <span className="font-bold text-slate-900">{formatCurrency(user.tunjangan)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Lembur / Jam</span>
                <span className="font-bold text-slate-900">{formatCurrency(user.lemburPerJam)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Potongan BPJS</span>
                <span className="font-bold text-rose-700">{formatCurrency(user.potonganBpjs)}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Potongan Tidak Masuk</span>
                <span className="font-bold text-rose-700">
                  {formatCurrency(user.potonganTidakMasuk ?? user.potonganAlpa)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">Potongan Lupa Absen</span>
                <span className="font-bold text-rose-700">
                  {formatCurrency(user.potonganLupaAbsensi ?? user.potonganLupaAbsen)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <SkeuomorphicButton
            variant="secondary"
            size="md"
            icon={Printer}
            type="button"
            onClick={() => {
              onClose();
              onPrintIdCard(user);
            }}
          >
            Cetak ID Card
          </SkeuomorphicButton>

          <div className="flex items-center space-x-2">
            <SkeuomorphicButton variant="secondary" size="md" type="button" onClick={onClose}>
              Tutup
            </SkeuomorphicButton>
            <SkeuomorphicButton
              variant="primary"
              size="md"
              icon={Pencil}
              type="button"
              onClick={() => {
                onClose();
                onEdit(user);
              }}
            >
              Edit Personil
            </SkeuomorphicButton>
          </div>
        </div>
      </div>
    </div>
  );
};
