import { Division, SecurityRank, UserRole, type User } from '@patrol/types';

export const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_REGEX = /^[0-9+\-\s()]{8,20}$/;

export const DIVISION_OPTIONS: Array<{ value: Division; label: string; shortLabel: string }> = [
  { value: Division.SECURITY, label: 'Security (Satpam)', shortLabel: 'Security' },
  { value: Division.CLEANING, label: 'Cleaning Service', shortLabel: 'Cleaning' },
  { value: Division.DRIVER, label: 'Driver Logistik', shortLabel: 'Driver' },
  { value: Division.STAFF, label: 'Staf & Manajemen', shortLabel: 'Staf' },
];

export const ROLE_OPTIONS: Array<{ value: UserRole; label: string; description: string }> = [
  { value: UserRole.SECURITY_OFFICER, label: 'Petugas Security', description: 'Patroli checkpoint QR, absensi & SOS' },
  { value: UserRole.CLEANER, label: 'Petugas Cleaning', description: 'Checklist sanitasi zona & absensi' },
  { value: UserRole.DRIVER, label: 'Driver Logistik', description: 'Log perjalanan armada & odometer' },
  { value: UserRole.STAFF, label: 'Staf Operasional', description: 'Aktivitas harian & absensi kantor' },
  { value: UserRole.SITE_SUPERVISOR, label: 'Site Supervisor / Danru', description: 'Pengawasan area tugas & laporan' },
  { value: UserRole.ADMIN_AREA, label: 'Admin Area', description: 'Kelola personil & operasional area' },
  { value: UserRole.OPS_MANAGER, label: 'Operations Manager', description: 'Monitoring lintas area & persetujuan' },
  { value: UserRole.HRD_PAYROLL, label: 'HRD & Payroll', description: 'Absensi, rekap jam kerja & gaji' },
  { value: UserRole.ADMIN_SUPER, label: 'Super Admin', description: 'Kendali penuh sistem & RBAC' },
];

export const DIVISION_DEFAULT_ROLE: Record<Division, UserRole> = {
  [Division.SECURITY]: UserRole.SECURITY_OFFICER,
  [Division.CLEANING]: UserRole.CLEANER,
  [Division.DRIVER]: UserRole.DRIVER,
  [Division.STAFF]: UserRole.STAFF,
};

export const SECURITY_RANK_OPTIONS: Array<{ value: SecurityRank; label: string }> = [
  { value: SecurityRank.ANGGOTA, label: 'Anggota Security' },
  { value: SecurityRank.KOMANDAN, label: 'Komandan Regu (Danru)' },
  { value: SecurityRank.CHIEF, label: 'Chief Security' },
];

const FINANCE_ROLES = new Set(['ADMIN_SUPER', 'SUPER_ADMIN', 'HRD_PAYROLL']);
const EMPLOYEE_MANAGER_ROLES = new Set(['ADMIN_SUPER', 'SUPER_ADMIN', 'ADMIN_AREA', 'OPS_MANAGER', 'HRD_PAYROLL']);
const EMPLOYEE_DELETE_ROLES = new Set(['ADMIN_SUPER', 'SUPER_ADMIN', 'ADMIN_AREA', 'OPS_MANAGER']);

export function canViewPayroll(role?: string | null): boolean {
  return Boolean(role && FINANCE_ROLES.has(String(role).toUpperCase()));
}

export function canManageEmployees(role?: string | null): boolean {
  return Boolean(role && EMPLOYEE_MANAGER_ROLES.has(String(role).toUpperCase()));
}

export function canDeleteEmployees(role?: string | null): boolean {
  return Boolean(role && EMPLOYEE_DELETE_ROLES.has(String(role).toUpperCase()));
}

export function isSuperAdminRole(role?: string | null): boolean {
  const upper = String(role || '').toUpperCase();
  return upper === 'ADMIN_SUPER' || upper === 'SUPER_ADMIN';
}

export function getDivisionMeta(division?: string | null): {
  label: string;
  badgeClass: string;
  avatarBgClass: string;
} {
  const norm = String(division || '').toUpperCase();
  switch (norm) {
    case 'CLEANING':
      return {
        label: 'Cleaning Service',
        badgeClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
        avatarBgClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'DRIVER':
      return {
        label: 'Driver Logistik',
        badgeClass: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
        avatarBgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'STAFF':
      return {
        label: 'Staf & Manajemen',
        badgeClass: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
        avatarBgClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
    default:
      return {
        label: 'Security',
        badgeClass: 'bg-[#D4A84B]/12 text-[#D4A84B] border-[#D4A84B]/30',
        avatarBgClass: 'bg-[#D4A84B]/15 text-[#D4A84B] border-[#D4A84B]/35',
      };
  }
}

export function getRoleLabel(role?: string | null): string {
  const found = ROLE_OPTIONS.find((r) => r.value === role);
  if (found) return found.label;
  if (String(role || '').toUpperCase() === 'SUPER_ADMIN') return 'Super Admin';
  return role || '-';
}

export function getSecurityRankLabel(rank?: string | null): string {
  if (!rank) return '-';
  const found = SECURITY_RANK_OPTIONS.find((r) => r.value === rank);
  return found ? found.label : rank;
}

export function formatRupiah(val: number | string | undefined | null): string {
  if (val === undefined || val === null || val === '') return '0';
  const clean = String(val).replace(/\D/g, '');
  if (!clean) return '0';
  return new Intl.NumberFormat('id-ID').format(Number(clean));
}

export function formatCurrencyId(val?: number | null): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.max(0, Number(val || 0)))}`;
}

export function parseRupiah(val: string): number {
  const num = Number(String(val).replace(/\D/g, ''));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function resolveUserSiteLabels(
  user: Partial<User>,
  siteLookup?: Map<string, string>,
): string[] {
  if (Array.isArray(user.siteNames) && user.siteNames.length > 0) {
    return Array.from(new Set(user.siteNames.filter(Boolean)));
  }
  if (Array.isArray(user.multiSiteIds) && user.multiSiteIds.length > 0 && siteLookup) {
    const names = user.multiSiteIds.map((id) => siteLookup.get(id)).filter(Boolean) as string[];
    if (names.length > 0) return Array.from(new Set(names));
  }
  if (user.siteName) return [user.siteName];
  return [];
}

export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * Mengompres dan mengubah ukuran gambar profil ke maksimal 400x400px JPEG Data URI
 * agar hemat bandwidth dan aman disimpan di database.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    throw new Error('Format foto harus JPG, PNG, atau WebP.');
  }
  if (file.size > MAX_AVATAR_UPLOAD_BYTES) {
    throw new Error('Ukuran file foto maksimal 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const maxDim = 400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser ini.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
