import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2, ShieldAlert } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: string;
  allowedRoles?: string[];
  disallowRoles?: string[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredPermission,
  allowedRoles,
  disallowRoles,
}) => {
  const { user, isAuthenticated, isLoading, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] flex flex-col items-center justify-center text-[#F5F5F7]">
        <Loader2 className="w-8 h-8 animate-spin text-[#D4A84B] mb-2" />
        <p className="text-xs text-[#A1A1A6] font-medium">Memverifikasi akses sistem...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const isDisallowed = Boolean(disallowRoles && disallowRoles.includes(user.role));

  const roleAllowed =
    !isDisallowed &&
    (!allowedRoles ||
      allowedRoles.length === 0 ||
      user.role === 'ADMIN_SUPER' ||
      allowedRoles.includes(user.role));

  if (!roleAllowed || (requiredPermission && !hasPermission(requiredPermission))) {
    return (
      <div className="min-h-screen bg-[#0B0B0D] flex flex-col items-center justify-center p-6 text-center text-[#F5F5F7]">
        <div className="w-16 h-16 rounded-[10px] bg-[#FF3B30]/10 border border-[#FF3B30]/30 flex items-center justify-center mb-4 text-[#FF3B30]">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-lg font-semibold">
          {isDisallowed ? 'Halaman Khusus Petugas Lapangan' : 'Akses Tidak Diberikan'}
        </h1>
        <p className="text-sm text-[#A1A1A6] mt-1 max-w-sm">
          {isDisallowed
            ? 'Akun manajemen/admin tidak dapat mengisi formulir operasional petugas lapangan. Gunakan menu Command Center untuk pemantauan.'
            : 'Peran akun Anda tidak memiliki izin untuk membuka halaman ini.'}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <a
            href="/beranda"
            className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[#D4A84B] hover:bg-[#C9A227] text-sm font-semibold text-[#0B0B0D] inline-flex items-center justify-center"
          >
            Kembali ke Beranda
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
