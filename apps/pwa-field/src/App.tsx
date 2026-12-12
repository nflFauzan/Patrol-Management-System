import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SosListenerProvider } from './context/SosListenerContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ADMIN_ROLES, isAdminOrSupervisorRole } from './components/layout/UnifiedShell';
import { LoginPage } from './pages/LoginPage';
import { FieldHomePage } from './pages/FieldHomePage';
import { ClockInPage } from './pages/ClockInPage';
import { ClockOutPage } from './pages/ClockOutPage';
import { LeavePage } from './pages/LeavePage';
import { AttendanceHistoryPage } from './pages/AttendanceHistoryPage';
import { PanicPage } from './pages/PanicPage';
import { ProfilePage } from './pages/ProfilePage';
import { PatrolScanPage } from './pages/PatrolScanPage';
import { DriverTripPage } from './pages/DriverTripPage';
import { CleaningChecklistPage } from './pages/CleaningChecklistPage';
import { StaffActivityPage } from './pages/StaffActivityPage';
import { HandoverPage } from './pages/HandoverPage';

// Lazy-loaded Admin / Finance / Supervisor Command Center pages (excluded from initial mobile bundle)
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminPatrolPage = lazy(() => import('./pages/admin/AdminPatrolPage'));
const AdminPayrollPage = lazy(() => import('./pages/admin/AdminPayrollPage'));
const AdminAttendancePage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminAttendancePage })),
);
const AdminSosPage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminSosPage })),
);
const AdminLeavePage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminLeavePage })),
);
const AdminLocationsPage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminLocationsPage })),
);
const AdminCheckpointsPage = lazy(() =>
  import('./pages/admin/AdminCheckpointsPage').then((m) => ({ default: m.AdminCheckpointsPage })),
);
const AdminAreaCreatePage = lazy(() =>
  import('./pages/admin/AdminAreaPages').then((m) => ({ default: m.AdminAreaCreatePage })),
);
const AdminAreaDetailPage = lazy(() =>
  import('./pages/admin/AdminAreaPages').then((m) => ({ default: m.AdminAreaDetailPage })),
);
const AdminAreaEditPage = lazy(() =>
  import('./pages/admin/AdminAreaPages').then((m) => ({ default: m.AdminAreaEditPage })),
);
const AdminEmployeesListPage = lazy(() =>
  import('./pages/admin/AdminEmployeePages').then((m) => ({ default: m.AdminEmployeesListPage })),
);
const AdminEmployeeCreatePage = lazy(() =>
  import('./pages/admin/AdminEmployeePages').then((m) => ({ default: m.AdminEmployeeCreatePage })),
);
const AdminEmployeeEditPage = lazy(() =>
  import('./pages/admin/AdminEmployeePages').then((m) => ({ default: m.AdminEmployeeEditPage })),
);
const AdminEmployeeDetailPage = lazy(() =>
  import('./pages/admin/AdminEmployeePages').then((m) => ({ default: m.AdminEmployeeDetailPage })),
);
const AdminBroadcastPage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminBroadcastPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminManagementPages').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminCheckpointInspectPage = lazy(
  () => import('./pages/admin/AdminCheckpointInspectPage'),
);

const LazyFallback = () => (
  <div className="min-h-screen bg-[#0B0B0D] flex items-center justify-center text-[#D4A84B]">
    <Loader2 className="w-7 h-7 animate-spin" />
  </div>
);

const RoleHomeRouter: React.FC = () => {
  const { user } = useAuth();
  if (isAdminOrSupervisorRole(user?.role)) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AdminDashboardPage />
      </Suspense>
    );
  }
  return <FieldHomePage />;
};

const RoleTaskRouter: React.FC = () => {
  const { user } = useAuth();
  const div = (user?.division || 'SECURITY').toUpperCase();
  if (div === 'DRIVER') return <DriverTripPage />;
  if (div === 'CLEANING') return <CleaningChecklistPage />;
  if (div === 'STAFF') return <StaffActivityPage />;
  return <PatrolScanPage />;
};

const RoleSosRouter: React.FC = () => {
  const { user } = useAuth();
  if (isAdminOrSupervisorRole(user?.role)) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AdminSosPage />
      </Suspense>
    );
  }
  return <PanicPage />;
};

const RolePatrolScanRouter: React.FC = () => {
  const { user } = useAuth();
  if (isAdminOrSupervisorRole(user?.role)) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AdminCheckpointInspectPage />
      </Suspense>
    );
  }
  return <PatrolScanPage />;
};

const ADMIN_ROLE_LIST = Array.from(ADMIN_ROLES);
const SITE_MANAGER_ROLES = ['ADMIN_SUPER', 'ADMIN_AREA', 'OPS_MANAGER', 'SUPER_ADMIN'];
const EMPLOYEE_MANAGER_ROLES = ['ADMIN_SUPER', 'ADMIN_AREA', 'OPS_MANAGER', 'HRD_PAYROLL', 'SUPER_ADMIN'];

export default function App() {
  return (
    <AuthProvider>
      <SosListenerProvider>
        <BrowserRouter>
          <Suspense fallback={<LazyFallback />}>
            <Routes>
              {/* Public Authentication (Zero .php routes) */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<Navigate to="/beranda" replace />} />
              <Route path="/dashboard" element={<Navigate to="/beranda" replace />} />

              {/* Unified Home */}
              <Route
                path="/beranda"
                element={
                  <ProtectedRoute>
                    <RoleHomeRouter />
                  </ProtectedRoute>
                }
              />

              {/* Field Officer Clean Semantic Routes (strictly separated from Admin roles) */}
              <Route path="/tugas" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><RoleTaskRouter /></ProtectedRoute>} />
              <Route path="/riwayat" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><AttendanceHistoryPage /></ProtectedRoute>} />
              <Route path="/profil" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/handover" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><HandoverPage /></ProtectedRoute>} />
              <Route path="/clock-in" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><ClockInPage /></ProtectedRoute>} />
              <Route path="/clock-out" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><ClockOutPage /></ProtectedRoute>} />
              <Route path="/leave" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><LeavePage /></ProtectedRoute>} />
              <Route path="/patrol-scan" element={<ProtectedRoute><RolePatrolScanRouter /></ProtectedRoute>} />
              <Route path="/driver-trip" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><DriverTripPage /></ProtectedRoute>} />
              <Route path="/cleaning-checklist" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><CleaningChecklistPage /></ProtectedRoute>} />
              <Route path="/staff-activity" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><StaffActivityPage /></ProtectedRoute>} />
              <Route path="/panic" element={<ProtectedRoute disallowRoles={ADMIN_ROLE_LIST}><PanicPage /></ProtectedRoute>} />

              {/* Shared / Role-Aware SOS */}
              <Route path="/darurat-sos" element={<ProtectedRoute><RoleSosRouter /></ProtectedRoute>} />

              {/* Admin / HR & Finance / Supervisor Lazy Routes */}
              <Route
                path="/absensi"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminAttendancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patroli"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminPatrolPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/izin-cuti"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminLeavePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/gaji"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN_SUPER', 'HRD_PAYROLL', 'SUPER_ADMIN']}>
                    <AdminPayrollPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminLocationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi/checkpoint"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminCheckpointsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi/detail/:siteId"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminAreaDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi/area/tambah"
                element={
                  <ProtectedRoute allowedRoles={SITE_MANAGER_ROLES}>
                    <AdminAreaCreatePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi/area/:id"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminAreaDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/lokasi/area/:id/edit"
                element={
                  <ProtectedRoute allowedRoles={SITE_MANAGER_ROLES}>
                    <AdminAreaEditPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/karyawan"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminEmployeesListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/karyawan/new"
                element={
                  <ProtectedRoute allowedRoles={EMPLOYEE_MANAGER_ROLES}>
                    <AdminEmployeeCreatePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/karyawan/edit/:id"
                element={
                  <ProtectedRoute allowedRoles={EMPLOYEE_MANAGER_ROLES}>
                    <AdminEmployeeEditPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/karyawan/:id"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminEmployeeDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/siaran"
                element={
                  <ProtectedRoute allowedRoles={ADMIN_ROLE_LIST}>
                    <AdminBroadcastPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pengaturan"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN_SUPER', 'HRD_PAYROLL', 'SUPER_ADMIN']}>
                    <AdminSettingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/beranda" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </SosListenerProvider>
    </AuthProvider>
  );
}
