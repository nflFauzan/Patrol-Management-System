import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Clock,
  ShieldCheck,
  AlertTriangle,
  CalendarOff,
  Wallet,
  MapPin,
  QrCode,
  Users,
  Megaphone,
  Settings,
  LogOut,
  Menu,
  X,
  Home,
  ClipboardCheck,
  History,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { getRoleLabel } from '../admin/employees/employeeConstants';

export const ADMIN_ROLES = new Set([
  'ADMIN_SUPER',
  'HRD_PAYROLL',
  'OPS_MANAGER',
  'SITE_SUPERVISOR',
  'ADMIN_AREA',
  'SUPER_ADMIN',
]);

export function isAdminOrSupervisorRole(role?: string): boolean {
  return Boolean(role && ADMIN_ROLES.has(role));
}

interface UnifiedShellProps {
  title: string;
  children: React.ReactNode;
}

export const UnifiedShell: React.FC<UnifiedShellProps> = ({ title, children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerRef = useDialogAccessibility(mobileMenuOpen, () => setMobileMenuOpen(false));

  const isManager = isAdminOrSupervisorRole(user?.role);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  if (!isManager) {
    const fieldNav = [
      { to: '/beranda', label: 'Beranda', icon: Home },
      { to: '/tugas', label: 'Tugas', icon: ClipboardCheck },
      { to: '/riwayat', label: 'Riwayat', icon: History },
      { to: '/profil', label: 'Profil', icon: UserIcon },
    ];

    return (
      <div className="min-h-screen bg-[#0B0B0D] text-[#F5F5F7] flex flex-col">
        <header className="sticky top-0 z-30 h-[60px] bg-[#111113] border-b border-[#2E2E32] px-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo-ps.png" alt="PT Berdikari Maju Selaras" className="w-7 h-7 rounded-md object-contain" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#D4A84B] truncate">PT Berdikari Maju Selaras</p>
              <p className="text-xs text-[#A1A1A6] truncate">{title}</p>
            </div>
          </div>
          <NavLink
            to="/darurat-sos"
            className="min-h-[40px] px-3 rounded-lg bg-[#FF3B30] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <AlertTriangle className="w-4 h-4" />
            SOS
          </NavLink>
        </header>

        <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-28">{children}</main>

        <nav
          aria-label="Navigasi Utama Petugas"
          className="fixed bottom-0 inset-x-0 z-40 bg-[#111113] border-t border-[#2E2E32] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
            {fieldNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                      isActive ? 'text-[#D4A84B]' : 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                    }`
                  }
                >
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  const navGroups: Array<{
    label: string;
    items: Array<{
      to: string;
      label: string;
      icon: React.ComponentType<any>;
      end?: boolean;
      matchPath?: (pathname: string) => boolean;
    }>;
  }> = [
    {
      label: 'OPERASIONAL',
      items: [
        { to: '/beranda', label: 'Beranda', icon: LayoutDashboard },
        { to: '/absensi', label: 'Absensi', icon: Clock },
        { to: '/patroli', label: 'Patroli & Tugas', icon: ShieldCheck },
        { to: '/darurat-sos', label: 'Darurat SOS', icon: AlertTriangle },
        { to: '/izin-cuti', label: 'Izin & Cuti', icon: CalendarOff },
      ],
    },
    {
      label: 'KEUANGAN & HR',
      items: [{ to: '/gaji', label: 'Gaji & Laporan', icon: Wallet }],
    },
    {
      label: 'DATA MASTER',
      items: [
        {
          to: '/lokasi',
          label: 'Lokasi & Area',
          icon: MapPin,
          end: true,
          matchPath: (p) =>
            p === '/lokasi' || p.startsWith('/lokasi/detail/') || p.startsWith('/lokasi/area/'),
        },
        { to: '/lokasi/checkpoint', label: 'Checkpoint QR', icon: QrCode },
        { to: '/karyawan', label: 'Karyawan', icon: Users },
      ],
    },
    {
      label: 'SISTEM',
      items: [
        { to: '/siaran', label: 'Pesan Siaran', icon: Megaphone },
        { to: '/pengaturan', label: 'Pengaturan', icon: Settings },
      ],
    },
  ];

  const renderSidebarLinks = (onClickItem?: () => void) => (
    <nav
      aria-label="Navigasi Utama Command Center"
      className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
    >
      {navGroups.map((group) => (
        <div key={group.label}>
          <p className="px-3 mb-2 text-[11px] font-medium uppercase tracking-wider text-[#6B6B70]">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              if (item.matchPath) {
                const active = item.matchPath(location.pathname);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onClickItem}
                    aria-current={active ? 'page' : undefined}
                    className={`h-12 px-3 rounded-[10px] flex items-center gap-3 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#D4A84B]/15 text-[#D4A84B] border border-[#D4A84B]/30'
                        : 'text-[#A1A1A6] hover:bg-[#242428] hover:text-[#F5F5F7] border border-transparent'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              }
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onClickItem}
                  className={({ isActive }) =>
                    `h-12 px-3 rounded-[10px] flex items-center gap-3 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#D4A84B]/15 text-[#D4A84B] border border-[#D4A84B]/30'
                        : 'text-[#A1A1A6] hover:bg-[#242428] hover:text-[#F5F5F7] border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F5F7] flex">
      {/* Desktop Sidebar (264px X-Style + Brand Gold) */}
      <aside className="hidden lg:flex lg:w-[264px] lg:flex-col bg-[#1A1A1D] border-r border-[#2E2E32] shrink-0 sticky top-0 h-screen">
        <div className="h-[60px] px-4 border-b border-[#2E2E32] flex items-center gap-3">
          <img src="/logo-ps.png" alt="Logo" className="w-8 h-8 rounded-md object-contain" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#D4A84B] truncate">Berdikari Maju</p>
            <p className="text-[11px] text-[#A1A1A6] truncate">Command Center v2</p>
          </div>
        </div>

        {renderSidebarLinks()}

        <div className="p-3 border-t border-[#2E2E32] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#F5F5F7] truncate">{user?.fullName || user?.username}</p>
            <p className="text-[11px] text-[#A1A1A6] truncate">{getRoleLabel(user?.role)}</p>
          </div>
          <button
            type="button"
            aria-label="Keluar"
            onClick={handleLogout}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] text-[#A1A1A6] hover:bg-[#242428] hover:text-[#FF3B30]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu Command Center"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div
            ref={drawerRef}
            tabIndex={-1}
            className="relative w-72 max-w-[85vw] bg-[#1A1A1D] border-r border-[#2E2E32] flex flex-col h-full focus:outline-none"
          >
            <div className="h-[60px] px-4 border-b border-[#2E2E32] flex items-center justify-between">
              <span className="text-sm font-semibold text-[#D4A84B]">Menu Command Center</span>
              <button
                type="button"
                data-autofocus="true"
                aria-label="Tutup Menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#A1A1A6] hover:text-[#F5F5F7]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(() => setMobileMenuOpen(false))}
            <div className="p-3 border-t border-[#2E2E32]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] px-3 rounded-[10px] bg-[#242428] text-sm font-medium text-[#FF3B30] flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[60px] bg-[#111113] border-b border-[#2E2E32] px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka Menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[10px] bg-[#1A1A1D] border border-[#2E2E32] text-[#F5F5F7]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base lg:text-lg font-semibold text-[#F5F5F7] truncate">{title}</h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#A1A1A6]">
            <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-[#1A1A1D] border border-[#2E2E32]">
              {new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 bg-[#0B0B0D]">{children}</main>
      </div>
    </div>
  );
};
