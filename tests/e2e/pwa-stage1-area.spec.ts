import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const PWA_URL = process.env.E2E_PWA_URL || 'https://localhost:5173';
const SCREENSHOT_DIR = path.resolve(
  'C:/Users/HALLO/.gemini/antigravity/brain/eea55a1e-0ebf-4564-9367-f091b1704e53/scratch/e2e-screenshots',
);

test.use({
  ignoreHTTPSErrors: true,
  geolocation: { latitude: -6.566877, longitude: 106.857619 },
  permissions: ['geolocation'],
});

async function loginAsAdmin(page: any) {
  await page.goto(`${PWA_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#pwa-login-username').fill('admin');
  await page.locator('#pwa-login-password').fill('admin123');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url: URL) => !url.pathname.includes('/login'), { timeout: 15000 });
}

test.describe('Tahap 1: Data Induk Area / Site (Dark + Gold v2 Full E2E)', () => {
  test.setTimeout(90000);

  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('Full CRUD Area/Site, Peta Leaflet, Shift, Validasi Kode Duplikat & Password Hapus (Desktop 1440px)', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on('pageerror', (err) => {
      // Ignore Vite dev-mode self-signed SSL ServiceWorker warning under basicSsl
      if (!err.message.includes('dev-sw.js')) {
        pageErrors.push(err.message);
      }
    });
    page.on('response', (resp) => {
      if (resp.status() >= 500 && resp.url().includes('/api/v1/')) {
        serverErrors.push(`${resp.status()} ${resp.url()}`);
      }
    });

    // Mock Nominatim external geocoder to prevent external network flakiness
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

    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Daftar Area & Konfigurasi Shift/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 15000 });

    // 1. Verify table headers match pre-revamp structure
    await expect(page.locator('th:has-text("Area & Tipe Fasilitas")')).toBeVisible();
    await expect(page.locator('th:has-text("Alamat & PIC")')).toBeVisible();
    await expect(page.locator('th:has-text("Radius")')).toBeVisible();
    await expect(page.locator('th:has-text("Pos / Personil")')).toBeVisible();
    await expect(page.locator('th:has-text("Status")')).toBeVisible();
    await expect(page.locator('th:has-text("Aksi")')).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-01-list-desktop.png'),
      fullPage: true,
    });

    // 2. Open Tambah Area modal
    const suffix = Date.now().toString().slice(-5);
    const siteName = `Area Uji E2E ${suffix}`;
    const siteCode = `E2E${suffix}`;

    await page.getByRole('button', { name: 'Tambah Area' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tambah Area / Site Baru' })).toBeVisible();

    // Verify Leaflet map rendered with non-zero size
    const mapLocator = page.locator('[data-testid="area-leaflet-map"]').first();
    await expect(mapLocator).toBeVisible();
    const mapBox = await mapLocator.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.width).toBeGreaterThan(200);
    expect(mapBox!.height).toBeGreaterThanOrEqual(240);

    // Test "Lokasi Saya" GPS button
    await page.getByRole('button', { name: /Lokasi Saya/i }).click();
    await expect(page.locator('#area-lat-create')).toHaveValue('-6.566877');
    await expect(page.locator('#area-lon-create')).toHaveValue('106.857619');

    // Test Nominatim address search
    await page.getByLabel('Cari alamat lokasi di peta').fill('Monumen Nasional');
    await page.getByRole('button', { name: 'Cari', exact: true }).click();
    await page.locator('[role="listbox"] button').first().click();
    await expect(page.locator('#area-lat-create')).toHaveValue('-6.175392');
    await expect(page.locator('#area-lon-create')).toHaveValue('106.827153');

    // Fill Section 1 & 2
    await page.locator('#area-name-create').fill(siteName);
    await page.locator('#area-code-create').fill(siteCode);
    await page.locator('#area-type-create').selectOption('Gudang');
    await page.locator('#area-city-create').fill('Jakarta Pusat');
    await page.locator('#area-address-create').fill('Jl. Medan Merdeka Barat No. 1');
    await page.locator('#area-desc-create').fill('Gudang uji integrasi tahap 1');
    await page.locator('#area-pic-create').fill('Budi Santoso E2E');
    await page.locator('#area-phone-create').fill('081299988877');

    // Test radius input typing without snapping back to 100
    const radiusInput = page.locator('#area-radius-create');
    await radiusInput.fill('');
    await radiusInput.fill('250');
    await expect(radiusInput).toHaveValue('250');

    // Test Shift Pagi selector
    await page.getByLabel('Jam Masuk Shift Pagi (Security & Cleaning)').selectOption('06');
    await page.getByLabel('Menit Masuk Shift Pagi (Security & Cleaning)').selectOption('30');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-02-modal-tambah.png'),
      fullPage: false,
    });

    // Submit Create & check 201
    const [createResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Simpan Area' }).click(),
    ]);
    expect(createResp.status()).toBe(201);

    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByText(siteName).first()).toBeVisible();

    // Reload and verify DB persistence
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 15000 });
    await page.getByLabel('Cari area atau site').fill(siteCode);
    await expect(page.getByText(siteName).first()).toBeVisible();
    await expect(page.getByText('250m').first()).toBeVisible();

    // 3. Test Duplicate Code Conflict (409)
    await page.getByRole('button', { name: 'Tambah Area' }).click();
    await page.locator('#area-name-create').fill(`Duplikat ${suffix}`);
    await page.locator('#area-code-create').fill(siteCode);
    await page.locator('#area-address-create').fill('Jl. Uji Duplikat');
    const [dupResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Simpan Area' }).click(),
    ]);
    expect(dupResp.status()).toBe(409);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/Kode Area sudah digunakan/i);
    await page.getByRole('button', { name: 'Batal' }).click();

    // 4. Test Edit Area (LIST -> EDIT)
    await page.getByRole('button', { name: `Edit ${siteName}` }).click();
    await expect(page.getByRole('heading', { name: `Edit Area / Site: ${siteName}` })).toBeVisible();
    await expect(page.locator('#area-radius-edit')).toHaveValue('250');
    await expect(page.locator('#area-pic-edit')).toHaveValue('Budi Santoso E2E');
    await expect(page.getByLabel('Jam Masuk Shift Pagi (Security & Cleaning)')).toHaveValue('06');
    await expect(page.getByLabel('Menit Masuk Shift Pagi (Security & Cleaning)')).toHaveValue('30');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-03-edit-view.png'),
      fullPage: true,
    });

    const updatedName = `${siteName} Updated`;
    await page.locator('#area-name-edit').fill(updatedName);
    await page.locator('#area-radius-edit').fill('350');

    const [updateResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/v1/sites/') && r.request().method() === 'PUT'),
      page.getByRole('button', { name: 'Simpan Perubahan' }).click(),
    ]);
    expect(updateResp.status()).toBe(200);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 15000 });
    await page.getByLabel('Cari area atau site').fill(siteCode);
    await expect(page.getByText(updatedName).first()).toBeVisible();
    await expect(page.getByText('350m').first()).toBeVisible();

    // 5. Test Delete / Deactivate with Real Password Verification
    await page.getByRole('button', { name: `Hapus ${updatedName}` }).click();
    await expect(page.getByRole('heading', { name: 'Konfirmasi Nonaktifkan Area' })).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-04-modal-hapus.png'),
      fullPage: false,
    });

    // Wrong password should be rejected
    await page.locator('#delete-admin-password').fill('salah123');
    const [badPassResp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/verify-password') && r.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Nonaktifkan Area' }).click(),
    ]);
    expect(badPassResp.status()).toBe(400);
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/tidak sesuai/i);

    // Correct password should verify & deactivate site
    await page.locator('#delete-admin-password').fill('admin123');
    const [goodPassResp, deleteResp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/auth/verify-password') && r.request().method() === 'POST',
      ),
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/sites/') && r.request().method() === 'DELETE',
      ),
      page.getByRole('button', { name: 'Nonaktifkan Area' }).click(),
    ]);
    expect(goodPassResp.status()).toBe(200);
    expect(deleteResp.status()).toBe(200);

    // Filter Nonaktif and verify deactivated site is listed as Nonaktif
    await page.getByRole('button', { name: /^Nonaktif/ }).click();
    await expect(page.getByText(updatedName).first()).toBeVisible();

    expect(serverErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile Viewport (375x812) Responsiveness, Zero Overflow & Map Render', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAsAdmin(page);

    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Daftar Area & Konfigurasi Shift/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 15000 });

    const overflowList = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowList).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-05-mobile-list.png'),
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Tambah Area' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    const mapLocator = page.locator('[data-testid="area-leaflet-map"]').first();
    await expect(mapLocator).toBeVisible();
    const mapBox = await mapLocator.boundingBox();
    expect(mapBox).not.toBeNull();
    expect(mapBox!.height).toBeGreaterThanOrEqual(240);

    const overflowModal = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflowModal).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'stage1-06-mobile-modal.png'),
      fullPage: false,
    });
  });
});
