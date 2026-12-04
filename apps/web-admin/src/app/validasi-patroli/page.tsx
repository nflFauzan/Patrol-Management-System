'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/AuthContext';
import { hasAdminPortalAccess } from '@patrol/types';
import { Loader2 } from 'lucide-react';

export default function ValidasiPatroliRedirectRoute() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    if (hasAdminPortalAccess(user)) {
      router.replace('/monitoring-patroli');
    } else {
      router.replace('/login?unauthorized=field');
    }
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
      <Loader2 className="w-8 h-8 animate-spin text-sky-400 mb-2" />
      <p className="text-xs text-slate-400">Mengarahkan ke modul yang sesuai...</p>
    </div>
  );
}
