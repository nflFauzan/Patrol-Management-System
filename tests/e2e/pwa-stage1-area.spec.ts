import { test, expect, type Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const PWA_URL = process.env.E2E_PWA_URL || 'https://localhost:5173';
const ADMIN_USER = process.env.E2E_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS || 'admin123';
const IS_READONLY = process.env.E2E_READONLY === '1';

const SCREENSHOT_DIR = path.resolve(
  'C:/Users/HALLO/.gemini/antigravity/brain/eea55a1e-0ebf-4564-9367-f091b1704e53/scratch/e2e-screenshots',
);

test.use({
  ignoreHTTPSErrors: true,
  geolocation: { latitude: -6.566877, longitude: 106.857619 },
  permissions: ['geolocation'],
});

async function loginAsAdmin(page: Page) {
  await page.goto(`${PWA_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#pwa-login-username').fill(ADMIN_USER);
  await page.locator('#pwa-login-password').fill(ADMIN_PASS);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url: URL) => !url.pathname.includes('/login'), { timeout: 20000 });
}

test.describe('Tahap 1 Revamp: Data Induk Area / Site + Dynamic Role-Based Shift E2E', () => {
  test.setTimeout(120000);

  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('Non-destructive Flow: Tabel Bersih, Halaman Tambah, Detail Area & Edit View (Desktop 1440px)', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('pageerror', (err) => {
      if (!err.message.includes('dev-sw.js')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (resp) => {
      if (resp.status() >= 500 && resp.url().includes('/api/v1/')) {
        serverErrors.push(`${resp.status()} ${resp.url()}`);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);

    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Daftar Area & Konfigurasi Shift/i }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 20000 });

    // Verify revamped clean columns and removal of Pos / Personil column from list
    await expect(page.locator('th:has-text("Kode Area")')).toBeVisible();
    await expect(page.locator('th:has-text("Nama Area")')).toBeVisible();
    await expect(page.locator('th:has-text("PIC Area")')).toBeVisible();
    await expect(page.locator('th:has-text("Radius")')).toBeVisible();
    await expect(page.locator('th:has-text("Status")')).toBeVisible();
    await expect(page.locator('th:has-text("Aksi")')).toBeVisible();
    await expect(page.locator('th:has-text("Pos / Personil")')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-01-list-desktop.png'),
      fullPage: true,
    });

    // Navigate to dedicated Create page (/lokasi/area/tambah)
    await page.getByRole('link', { name: /Tambah Area/i }).click();
    await page.waitForURL('**/lokasi/area/tambah', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: 'Tambah Area / Site Baru' })).toBeVisible();

    // Verify removed fields & labels
    await expect(page.getByText('Jam Operasional Fasilitas')).toHaveCount(0);
    await expect(page.getByText(/Lintas Hari/i)).toHaveCount(0);
    await expect(page.locator('#area-status-create')).toHaveCount(0);
    await expect(page.locator('#area-city-create')).toHaveValue('');

    // Verify 3 default shifts and dynamic shift + role toggle behavior
    await expect(page.locator('#shift-name-0')).toHaveValue('Shift Pagi');
    await expect(page.locator('#shift-name-1')).toHaveValue('Shift Siang');
    await expect(page.locator('#shift-name-2')).toHaveValue('Shift Malam');

    await page.getByRole('button', { name: /Tambah Shift/i }).click();
    await expect(page.locator('#shift-name-3')).toHaveValue('Shift Khusus 4');
    await page.getByRole('button', { name: 'Role Tertentu' }).nth(3).click();
    await expect(page.getByRole('button', { name: /Security Officer/i }).first()).toBeVisible();

    const mapCreate = page.locator('[data-testid="area-leaflet-map"]').first();
    await expect(mapCreate).toBeVisible();
    const mapCreateBox = await mapCreate.boundingBox();
    expect(mapCreateBox).not.toBeNull();
    expect(mapCreateBox!.width).toBeGreaterThan(250);
    expect(mapCreateBox!.height).toBeGreaterThanOrEqual(240);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-02-create-page.png'),
      fullPage: true,
    });

    // Cancel returns cleanly to /lokasi
    await page.getByRole('button', { name: 'Batal' }).click();
    await page.waitForURL('**/lokasi', { timeout: 15000 });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 15000 });

    // Open Detail page of first site in table
    const firstAreaLink = page.locator('tbody tr td:nth-child(2) a').first();
    await expect(firstAreaLink).toBeVisible();
    await firstAreaLink.click();
    await page.waitForURL(/\/lokasi\/area\/[^/]+$/, { timeout: 15000 });

    await expect(page.getByText('Jadwal Shift Operasional')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('tab', { name: /Pos Checkpoint QR/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Personil Bertugas/i })).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-03-detail-page.png'),
      fullPage: true,
    });

    // Switch tab to Personil Bertugas
    await page.getByRole('tab', { name: /Personil Bertugas/i }).click();
    await expect(page.getByRole('tab', { name: /Personil Bertugas/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Navigate from Detail -> Edit page (/lokasi/area/:id/edit)
    await page.getByRole('link', { name: /Edit Area/i }).click();
    await page.waitForURL(/\/lokasi\/area\/[^/]+\/edit$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name: /Edit Area \/ Site:/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('#area-status-edit')).toBeVisible();
    await expect(page.getByText('Jam Operasional Fasilitas')).toHaveCount(0);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-04-edit-page.png'),
      fullPage: true,
    });

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Full CRUD + Dynamic Role Shifts Persistence, Duplicate Code 409 & Password Deactivate', async ({
    page,
  }) => {
    test.skip(IS_READONLY, 'Skipped mutating CRUD test when E2E_READONLY=1');

    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('pageerror', (err) => {
      if (!err.message.includes('dev-sw.js')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (resp) => {
      if (resp.status() >= 500 && resp.url().includes('/api/v1/')) {
        serverErrors.push(`${resp.status()} ${resp.url()}`);
      }
    });

    await page.route('https://nominatim.openstreetmap.org/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            display_name: 'Monumen Nasional, Gambir, Jakarta Pusat, Indonesia',
            lat: '-6.175392',
            lon: '106.827153',
          },
        ]),
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsAdmin(page);

    const suffix = Date.now().toString().slice(-5);
    const siteName = `Area Revamp ${suffix}`;
    const siteCode = `RV${suffix}`;

    await page.goto(`${PWA_URL}/lokasi/area/tambah`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Tambah Area / Site Baru' })).toBeVisible({
      timeout: 15000,
    });

    await page.getByRole('button', { name: /Lokasi Saya/i }).click();
    await expect(page.locator('#area-lat-create')).toHaveValue('-6.566877');
    await expect(page.locator('#area-lon-create')).toHaveValue('106.857619');

    await page.getByLabel('Cari alamat lokasi di peta').fill('Monumen Nasional');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await page.locator('[role="listbox"] button').first().click();
    await expect(page.locator('#area-lat-create')).toHaveValue('-6.175392');

    await page.locator('#area-name-create').fill(siteName);
    await page.locator('#area-code-create').fill(siteCode);
    await page.locator('#area-type-create').selectOption('Gudang');
    await page.locator('#area-city-create').fill('Jakarta Pusat');
    await page.locator('#area-address-create').fill('Jl. Medan Merdeka Barat No. 1');
    await page.locator('#area-desc-create').fill('Gudang uji dynamic shift');
    await page.locator('#area-pic-create').fill('Budi Santoso');
    await page.locator('#area-phone-create').fill('081299988877');

    const radiusInput = page.locator('#area-radius-create');
    await radiusInput.fill('');
    await radiusInput.fill('250');
    await expect(radiusInput).toHaveValue('250');

    // Add 4th shift targeted to Cleaning Service
    await page.getByRole('button', { name: /Tambah Shift/i }).click();
    await page.locator('#shift-name-3').fill('Shift CS Pagi');
    await page.getByRole('button', { name: 'Role Tertentu' }).nth(3).click();
    await page.getByRole('button', { name: 'Security Officer' }).last().click(); // toggle off default
    await page.getByRole('button', { name: 'Cleaning Service' }).last().click();

    const [createResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Simpan Area' }).click(),
    ]);
    expect(createResp.status()).toBe(201);

    await page.waitForURL('**/lokasi', { timeout: 15000 });
    await page.getByLabel('Cari area atau site').fill(siteCode);
    await expect(page.getByText(siteName).first()).toBeVisible();
    await expect(page.getByText('250m').first()).toBeVisible();

    // Open Detail page and verify 4 shifts persisted including Shift CS Pagi
    await page.getByRole('link', { name: siteName }).first().click();
    await page.waitForURL(/\/lokasi\/area\/[^/]+$/, { timeout: 15000 });
    await expect(page.getByText('Shift CS Pagi')).toBeVisible();
    await expect(page.getByText('Cleaning Service')).toBeVisible();

    // Duplicate Code Conflict check on /lokasi/area/tambah
    await page.goto(`${PWA_URL}/lokasi/area/tambah`, { waitUntil: 'domcontentloaded' });
    await page.locator('#area-name-create').fill(`Duplikat ${suffix}`);
    await page.locator('#area-code-create').fill(siteCode);
    await page.locator('#area-city-create').fill('Bandung');
    await page.locator('#area-address-create').fill('Jl. Duplikat');
    const [dupResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Simpan Area' }).click(),
    ]);
    expect(dupResp.status()).toBe(409);
    await expect(page.getByRole('alert')).toContainText(/Kode Area sudah digunakan/i);

    // Edit flow
    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Cari area atau site').fill(siteCode);
    await page.getByRole('link', { name: `Edit ${siteName}` }).click();
    await page.waitForURL(/\/lokasi\/area\/[^/]+\/edit$/, { timeout: 15000 });

    const updatedName = `${siteName} Edit`;
    await page.locator('#area-name-edit').fill(updatedName);
    await page.locator('#area-radius-edit').fill('350');

    const [updateResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites/') && r.request().method() === 'PUT'),
      page.getByRole('button', { name: 'Simpan Perubahan' }).click(),
    ]);
    expect(updateResp.status()).toBe(200);
    await page.waitForURL(/\/lokasi\/area\/[^/]+$/, { timeout: 15000 });
    await expect(page.getByRole('heading', { name: updatedName })).toBeVisible();

    // Deactivate with real password verification
    await page.getByRole('button', { name: /Nonaktifkan Area/i }).click();
    await expect(page.getByRole('heading', { name: 'Konfirmasi Nonaktifkan Area' })).toBeVisible();

    await page.locator('#delete-admin-password').fill('salah123');
    const [badPassResp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/verify-password') && r.request().method() === 'POST',
      ),
      page.getByRole('dialog').getByRole('button', { name: 'Nonaktifkan Area' }).click(),
    ]);
    expect(badPassResp.status()).toBe(400);

    await page.locator('#delete-admin-password').fill(ADMIN_PASS);
    const [goodPassResp, deleteResp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/verify-password') && r.request().method() === 'POST',
      ),
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/sites/') && r.request().method() === 'DELETE',
      ),
      page.getByRole('dialog').getByRole('button', { name: 'Nonaktifkan Area' }).click(),
    ]);
    expect(goodPassResp.status()).toBe(200);
    expect(deleteResp.status()).toBe(200);

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile Viewport (375x812) Responsiveness & Zero Horizontal Overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAsAdmin(page);

    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Daftar Area & Konfigurasi Shift/i }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 20000 });

    const overflowList = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowList).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-05-mobile-list.png'),
      fullPage: true,
    });

    await page.getByRole('link', { name: /Tambah Area/i }).click();
    await page.waitForURL('**/lokasi/area/tambah', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: 'Tambah Area / Site Baru' })).toBeVisible();

    const mapLocator = page.locator('[data-testid="area-leaflet-map"]').first();
    await expect(mapLocator).toBeVisible();
    const mapBox = await mapLocator.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.height).toBeGreaterThanOrEqual(240);

    const overflowForm = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowForm).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'revamp-06-mobile-create.png'),
      fullPage: false,
    });
  });
});
