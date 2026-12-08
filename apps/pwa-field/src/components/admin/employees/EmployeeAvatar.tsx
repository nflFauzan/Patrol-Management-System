import React, { useState } from 'react';
import { getDivisionMeta } from './employeeConstants';

interface EmployeeAvatarProps {
  avatarUrl?: string | null;
  fullName?: string | null;
  division?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<EmployeeAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs rounded-[10px]',
  md: 'w-11 h-11 text-sm rounded-[11px]',
  lg: 'w-16 h-16 text-lg rounded-[14px]',
  xl: 'w-20 h-20 text-xl rounded-[16px]',
};

function getInitials(name?: string | null): string {
  const parts = String(name || 'K')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const EmployeeAvatar: React.FC<EmployeeAvatarProps> = ({
  avatarUrl,
  fullName,
  division,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const meta = getDivisionMeta(division);
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={`Foto ${fullName || 'karyawan'}`}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} object-cover border border-[#2E2E32] bg-[#111113] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={`Inisial ${fullName || 'karyawan'}`}
      className={`${sizeClass} ${meta.avatarBgClass} border font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {getInitials(fullName)}
    </div>
  );
};
