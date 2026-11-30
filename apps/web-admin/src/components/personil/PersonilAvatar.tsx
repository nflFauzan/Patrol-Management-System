'use client';

import React, { useState, useEffect } from 'react';

interface PersonilAvatarProps {
  photoUrl?: string | null;
  fullName: string;
  division?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PersonilAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs rounded-full',
  md: 'w-12 h-12 text-sm rounded-2xl',
  lg: 'w-20 h-20 text-xl rounded-2xl',
  xl: 'w-28 h-28 text-2xl rounded-3xl',
};

const DIVISION_BG: Record<string, string> = {
  SECURITY: 'bg-sky-100 text-sky-700 border-sky-200',
  CLEANING: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  DRIVER: 'bg-amber-100 text-amber-700 border-amber-200',
  STAFF: 'bg-indigo-100 text-indigo-700 border-indigo-200',
};

function getInitials(name: string): string {
  const parts = (name || 'P').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const PersonilAvatar: React.FC<PersonilAvatarProps> = ({
  photoUrl,
  fullName,
  division = 'SECURITY',
  size = 'sm',
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const sizeCls = SIZE_CLASSES[size];
  const colorCls = DIVISION_BG[division] || 'bg-slate-100 text-slate-700 border-slate-200';

  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={fullName}
        onError={() => setImgError(true)}
        className={`${sizeCls} object-cover border border-slate-200/90 shadow-2xs shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={fullName}
      className={`${sizeCls} ${colorCls} border font-bold flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {getInitials(fullName)}
    </div>
  );
};
