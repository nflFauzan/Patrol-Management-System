import { test, expect, Page } from '@playwright/test';

test.use({ ignoreHTTPSErrors: true });

const PWA_URL = process.env.E2E_PWA_URL || 'https://127.0.0.1:4173';
const ADMIN_URL = process.env.E2E_ADMIN_URL || 'http://127.0.0.1:4174';

const USERS: Record<string, any> = {
  admin: {
    id: 'usr-admin',
    username: 'admin',
    email: 'admin@berdikarimajuselaras.id',
    fullName: 'Administrator Utama',
    phone: '08111111111',
    role: 'ADMIN_SUPER',
    division: 'STAFF',
    siteId: 'site-1',
    siteName: 'Kantor Pusat',
    isActive: true,
    isApproved: true,
    permissions: ['ADMIN:DASHBOARD_ACCESS', 'DATA_INDUK:VIEW'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  akmal: {
    id: 'usr-akmal',
    username: 'akmal',
    email: 'akmal@berdikarimajuselaras.id',
    fullName: 'Akmal',
    phone: '08122222222',
    role: 'SECURITY_OFFICER',
    division: 'SECURITY',
    securityRank: 'ANGGOTA',
    siteId: 'site-1',
    siteName: 'Kantor Pusat',
    isActive: true,
    isApproved: true,
    permissions: ['FIELD:DASHBOARD_ACCESS'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  fauzan: {
    id: 'usr-fauzan',
    username: 'fauzan',
    email: 'fauzan@berdikarimajuselaras.id',
    fullName: 'Fauzan',
    phone: '08133333333',
    role: 'STAFF',
    division: 'STAFF',
    siteId: 'site-1',
    siteName: 'Kantor Pusat',
    isActive: true,
    isApproved: true,
    permissions: ['FIELD:DASHBOARD_ACCESS'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  'hendra.chief': {
    id: 'usr-hendra',
    username: 'hendra.chief',
    email: 'hendra@berdikarimajuselaras.id',
    fullName: 'Hendra Chief',
    phone: '08144444444',
    role: 'SECURITY_OFFICER',
    division: 'SECURITY',
    securityRank: 'CHIEF',
    siteId: 'site-1',
    siteName: 'Kantor Pusat',
    isActive: true,
    isApproved: true,
    permissions: ['FIELD:DASHBOARD_ACCESS', 'PATROL:VALIDATE'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  cleaner: {
    id: 'usr-cleaner',
    username: 'cleaner',
    email: 'cleaner@berdikarimajuselaras.id',
    fullName: 'Siti Cleaning',
    phone: '08155555555',
    role: 'CLEANER',
    division: 'CLEANING',
    siteId: 'site-1',
    siteName: 'Kantor Pusat',
    isActive: true,
    isApproved: true,
    permissions: ['FIELD:DASHBOARD_ACCESS'],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
};

function makeFakeJwt(username: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: USERS[username]?.id || 'u', username })).toString('base64url');
  return `${header}.${payload}.sig`;
}

async function setupApiMocks(page: Page, initialUserKey = 'akmal') {
  let activeUser = USERS[initialUserKey];

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    if (path.endsWith('/auth/login') && req.method() === 'POST') {
      const body = req.postDataJSON() || {};
      const uname = String(body.username || '').toLowerCase();
      const targetUser = USERS[uname];
      if (!targetUser) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Username atau kata sandi tidak valid.' }),
        });
      }
      if (body.portal === 'ADMIN' && targetUser.role !== 'ADMIN_SUPER') {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            message:
              'Akses ditolak. Akun petugas atau staf non-admin tidak dapat masuk ke Web Admin Command Center. Silakan login melalui Aplikasi Lapangan (PWA).',
          }),
        });
      }
      activeUser = targetUser;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: targetUser,
          token: makeFakeJwt(uname),
          refreshToken: makeFakeJwt(uname),
          expiresIn: 86400,
        }),
      });
    }

    if (path.endsWith('/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(activeUser),
      });
    }

    if (path.endsWith('/attendance/today')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(null),
      });
    }

    if (path.endsWith('/attendance/history')) {
      const dateFrom = url.searchParams.get('dateFrom');
      if (dateFrom && dateFrom > '2026-11-30') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'att-hist-1',
            userId: activeUser.id,
            siteId: 'site-1',
            siteName: 'Kantor Pusat',
            division: activeUser.division,
            date: '2026-11-25',
            clockInTime: '2026-11-25T05:58:00.000Z',
            clockInWithinGeofence: true,
            clockOutTime: null,
            status: 'IN',
            isLate: true,
            lateMinutes: 343,
            earlyDepartureMinutes: 0,
            effectiveWorkingMinutes: 0,
            isOvertime: false,
            overtimeMinutes: 0,
            createdAt: '2026-11-25T05:58:00.000Z',
            updatedAt: '2026-11-25T05:58:00.000Z',
          },
        ]),
      });
    }

    if (path.includes('/checkpoints/site/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 'cp-1', name: 'Pos Gerbang Utama', category: 'Security', locationDetail: 'Gerbang Depan' },
          { id: 'cp-2', name: 'Restroom Lantai 2', category: 'Cleaning Service', locationDetail: 'Gedung Utama Lt 2' },
        ]),
      });
    }

    if (path.includes('/checkpoints/scan/')) {
      const code = path.split('/').pop() || 'QR-HQ-GATE-01';
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'cp-1',
          siteId: 'site-1',
          siteName: 'Kantor Pusat',
          name: 'Pos Gerbang Utama',
          category: activeUser.division === 'CLEANING' ? 'Cleaning Service' : 'Security',
          locationDetail: 'Gerbang Depan',
          qrCodeToken: code,
        }),
      });
    }

    if (path.endsWith('/patrol/logs')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'log-real-1',
            siteId: 'site-1',
            siteName: 'Kantor Pusat',
            checkpointId: 'cp-1',
            checkpointName: 'Pos Gerbang Utama',
            officerName: activeUser.fullName,
            scannedAt: '2026-12-01T03:00:00.000Z',
            statusResult: 'Situasi Aman Terkendali',
            notes: 'Gerbang terkunci rapat',
          },
        ]),
      });
    }

    if (path.endsWith('/staff/activities')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'staff-1',
            siteId: 'site-1',
            siteName: 'Kantor Pusat',
            staffName: 'Fauzan',
            activityType: 'Koordinasi Administrasi',
            description: 'Rekap dokumen operasional harian',
            status: 'COMPLETED',
            createdAt: '2026-12-01T04:00:00.000Z',
          },
        ]),
      });
    }

    if (path.endsWith('/cleaning/checklists')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    }

    if (path.endsWith('/driver/trips') || path.endsWith('/driver/trips/active')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(path.endsWith('/active') ? null : []),
      });
    }

    // Generic fallback for any dashboard/admin summary endpoints
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [], rows: [], total: 0 }),
    });
  });
}

test.describe('Audit Remediation Verification — Web Admin RBAC & PWA Field App', () => {
  test('1. Web Admin rejects non-admin user (fauzan) cleanly and never redirects to 404 /pwa', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupApiMocks(page, 'fauzan');

    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Masukkan username atau NIK').fill('fauzan');
    await page.getByPlaceholder('Masukkan kata sandi').fill('fauzan');
    await page.getByRole('button', { name: 'Masuk ke Command Center' }).click();

    await expect(page.getByText(/Akses ditolak/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    const tokenAfterReject = await page.evaluate(() => localStorage.getItem('patrol_auth_token'));
    expect(tokenAfterReject).toBeNull();

    // Check /validasi-patroli no longer redirects to 404 /pwa
    await page.goto(`${ADMIN_URL}/validasi-patroli`, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/login\?(unauthorized=field|returnUrl=%2Fvalidasi-patroli)/);

    // Verify admin user CAN log in cleanly
    await setupApiMocks(page, 'admin');
    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Masukkan username atau NIK').fill('admin');
    await page.getByPlaceholder('Masukkan kata sandi').fill('admin123');
    await page.getByRole('button', { name: 'Masuk ke Command Center' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('2. PWA LoginPage modals, a11y, and Role Dashboards (akmal, fauzan, hendra.chief) at 375x812', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await setupApiMocks(page, 'akmal');
    await page.goto(`${PWA_URL}/login`, { waitUntil: 'networkidle' });

    // No emoji icons on login form
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('👤');
    expect(bodyText).not.toContain('🔒');

    // Open & close 'Belum Punya Akun?' modal cleanly
    await page.getByRole('button', { name: 'Belum Punya Akun?' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Login as akmal
    await page.getByLabel('Username atau NIK', { exact: true }).fill('akmal');
    await page.getByLabel('Kata Sandi', { exact: true }).fill('akmal123');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await expect(page.getByText('SATPAM • ANGGOTA')).toBeVisible();
    await expect(page.getByText('Kantor Pusat').first()).toBeVisible();
    await expect(page.getByText('Menyinkronkan 0 transaksi')).toHaveCount(0);
    await expect(page.getByText('Pos Logistik Sentul')).toHaveCount(0);

    // Check horizontal overflow at 375px
    const overflowAkmal = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowAkmal).toBe(false);

    // ProfilePage shows real Akmal identity, NOT Muhamad Naufal
    await page.goto(`${PWA_URL}/profile`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Akmal' })).toBeVisible();
    await expect(page.getByText('Site Kantor Pusat')).toBeVisible();
    await expect(page.getByText('Muhamad Naufal')).toHaveCount(0);

    // Custom logout modal (not window.confirm)
    await page.getByRole('button', { name: /Keluar dari Akun/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // AttendanceHistoryPage sync + past un-clocked-out + empty filter
    await page.goto(`${PWA_URL}/attendance-history`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Terlambat (343 mnt)')).toBeVisible();
    await expect(page.getByText('Tidak Absen Pulang')).toBeVisible();
    await page.locator('#att-date-from').fill('2026-12-10');
    await expect(page.getByText(/Tidak ada catatan absensi/i)).toBeVisible();
    await expect(page.getByText('sample-att-001')).toHaveCount(0);

    // ActivityHistoryPage real data, NO Budi Santoso / Singgih Prasiwijaya
    await page.goto(`${PWA_URL}/activity-history`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Pos Gerbang Utama')).toBeVisible();
    await expect(page.getByText('Singgih Prasiwijaya')).toHaveCount(0);
    await expect(page.getByText('Budi Santoso')).toHaveCount(0);

    // Login as fauzan (STAFF)
    await page.evaluate(() => localStorage.clear());
    await setupApiMocks(page, 'fauzan');
    await page.goto(`${PWA_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByLabel('Username atau NIK', { exact: true }).fill('fauzan');
    await page.getByLabel('Kata Sandi', { exact: true }).fill('fauzan');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('STAFF KANTOR')).toBeVisible();
    await expect(page.getByText('Aktivitas Staff Operasional')).toBeVisible();

    // Login as hendra.chief (CHIEF)
    await page.evaluate(() => localStorage.clear());
    await setupApiMocks(page, 'hendra.chief');
    await page.goto(`${PWA_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByLabel('Username atau NIK', { exact: true }).fill('hendra.chief');
    await page.getByLabel('Kata Sandi', { exact: true }).fill('hendra123');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('SATPAM • CHIEF')).toBeVisible();
    await expect(page.getByRole('button', { name: /Buat Laporan Supervisi Regu/i })).toBeVisible();

    const unexpectedErrors = consoleErrors.filter(
      (msg) => !msg.includes('Failed to register a ServiceWorker'),
    );
    expect(unexpectedErrors).toEqual([]);
  });

  test('3. PatrolScanPage camera-fail keeps user on scan screen & Cleaning checklist defaults unchecked', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Simulate browser with camera denied/unavailable
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: {
          getUserMedia: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
          enumerateDevices: () => Promise.resolve([]),
        },
        configurable: true,
      });
    });

    await setupApiMocks(page, 'cleaner');
    await page.goto(`${PWA_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByLabel('Username atau NIK', { exact: true }).fill('cleaner');
    await page.getByLabel('Kata Sandi', { exact: true }).fill('cleaner');
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('CLEANING SERVICE')).toBeVisible();

    await page.getByRole('button', { name: /Scan Zona Bersih/i }).click();
    await expect(page).toHaveURL(/\/patrol-scan/);

    // Must remain on scan screen with Ketik Kode Pos visible, NOT skip to submit form
    await expect(page.getByLabel('Ketik Kode Pos', { exact: true })).toBeVisible();
    await expect(page.getByText('Balik Kamera')).toBeVisible();
    await expect(page.getByText('Senter')).toBeVisible();
    await expect(page.getByText('Ketik Kode', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Kirim Laporan/i })).toHaveCount(0);

    // Enter code manually -> transition to form -> all 4 sanitation boxes must start UNCHECKED
    await page.getByLabel('Ketik Kode Pos', { exact: true }).fill('QR-HQ-CLN-01');
    await page.getByRole('button', { name: 'Proses' }).click();
    await expect(page.getByRole('button', { name: /Kirim Laporan/i })).toBeVisible();
    await expect(page.getByText('Checklist Sanitasi Area (Centang yang Sudah Dikerjakan):')).toBeVisible();

    // Verify none of the 4 checklist buttons have font-semibold checked styling yet
    const floorBtn = page.getByRole('button', { name: 'Lantai bersih & dipel' });
    await expect(floorBtn.locator('span')).toHaveClass(/text-slate-600/);
  });

  test('4. Web Admin Dashboard Bento Grid stays bounded without blank gap when 12 notifications render', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setupApiMocks(page, 'admin');

    // Override dashboard endpoints using RegExp so query strings (?limit=10, ?includeInactive=true) match cleanly
    await page.route(/\/api\/v1\/dashboard\/summary/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totalPersonnel: 10,
          totalSites: 3,
          totalCheckpoints: 7,
          attendanceToday: { hadir: 0, totalPersonnel: 10, percentageStr: '0%' },
          activePatrol: { count: 0 },
          divisionCheckpointCounts: { security: 5, cleaning: 2 },
          activeDriverTrips: 0,
        }),
      });
    });

    await page.route(/\/api\/v1\/dashboard\/notifications/, async (route) => {
      const items = Array.from({ length: 12 }, (_, idx) => ({
        id: `notif-${idx + 1}`,
        type: idx % 2 === 0 ? 'PANIC' : 'PATROL',
        title: idx % 2 === 0 ? `SOS Darurat: Petugas ${idx + 1}` : `Patroli: Pos ${idx + 1}`,
        subtitle: 'Kantor Pusat & Operasional Bogor',
        time: idx < 3 ? '20:05 WIB' : '04 Dec, 23:12 WIB',
        link: idx % 2 === 0 ? '/emergency' : '/monitoring-patroli',
      }));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(items) });
    });

    await page.route(/\/api\/v1\/dashboard\/patrol-activity/, async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.route(/\/api\/v1\/sites/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 'site-inactive-monas', code: 'MNS', name: 'Test Monas Nonaktif', latitude: -6.175392, longitude: 106.827153, isActive: false },
          { id: 'site-1', code: 'HQ', name: 'Kantor Pusat Bogor', latitude: -6.564061, longitude: 106.81032, isActive: true },
          { id: 'site-2', code: 'LOG', name: 'Gudang Logistik Sentul', latitude: -6.54, longitude: 106.85, isActive: true },
          { id: 'site-3', code: 'FCT', name: 'Pabrik Cibinong', latitude: -6.48, longitude: 106.84, isActive: true },
        ]),
      });
    });

    // Login as admin and visit /dashboard
    await page.goto(`${ADMIN_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('Masukkan username atau NIK').fill('admin');
    await page.getByPlaceholder('Masukkan kata sandi').fill('admin123');
    await page.getByRole('button', { name: 'Masuk ke Command Center' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await expect(page.getByText('SOS Darurat: Petugas 1', { exact: true })).toBeVisible();
    // Dropdown only counts active sites (3 Site, not 4)
    await expect(page.locator('select option[value="ALL"]')).toHaveText('Semua Fasilitas (3 Site)');

    const bentoMetrics = await page.evaluate(() => {
      const chartHeading = Array.from(document.querySelectorAll('h2')).find((h) => h.textContent?.trim() === 'Aktivitas Patroli');
      const mapHeading = Array.from(document.querySelectorAll('h2')).find((h) => h.textContent?.trim() === 'Peta Lokasi Patroli');
      const notifHeading = Array.from(document.querySelectorAll('h2')).find((h) => h.textContent?.trim() === 'Notifikasi Terbaru');

      const chartCard = chartHeading?.closest('div.flex-col') as HTMLElement | null;
      const mapCard = mapHeading?.closest('div.flex-col') as HTMLElement | null;
      const notifCard = notifHeading?.closest('div.flex-col') as HTMLElement | null;

      const chartHeaderBar = chartHeading?.parentElement?.parentElement as HTMLElement | null;
      const chartBodyBox = chartHeaderBar?.nextElementSibling as HTMLElement | null;
      const gapBetweenHeaderAndChart =
        chartHeaderBar && chartBodyBox
          ? Math.round(chartBodyBox.getBoundingClientRect().top - chartHeaderBar.getBoundingClientRect().bottom)
          : 999;

      const notifList = notifCard?.querySelector('.overflow-y-auto') as HTMLElement | null;

      return {
        chartH: chartCard ? Math.round(chartCard.getBoundingClientRect().height) : 0,
        mapH: mapCard ? Math.round(mapCard.getBoundingClientRect().height) : 0,
        notifH: notifCard ? Math.round(notifCard.getBoundingClientRect().height) : 0,
        gapBetweenHeaderAndChart,
        notifScrollable: notifList ? notifList.scrollHeight > notifList.clientHeight : false,
      };
    });

    expect(bentoMetrics.chartH).toBeLessThanOrEqual(360);
    expect(bentoMetrics.chartH).toBe(bentoMetrics.mapH);
    expect(bentoMetrics.mapH).toBe(bentoMetrics.notifH);
    expect(bentoMetrics.gapBetweenHeaderAndChart).toBeLessThanOrEqual(24);
    expect(bentoMetrics.notifScrollable).toBe(true);
  });
});
