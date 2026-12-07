import { test, expect, type Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

const PWA_URL = process.env.E2E_PWA_URL || 'https://localhost:5173';
const ADMIN_USER = process.env.E2E_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.E2E_ADMIN_PASS || 'admin123';

const SCREENSHOT_DIR = path.resolve(
  'C:/Users/HALLO/.gemini/antigravity/brain/8af7068a-fbb7-48f9-8cb2-7a552b789ccb/scratch/e2e-screenshots',
);
const HTML5_QRCODE_BUNDLE = path.resolve(
  __dirname,
  '../../node_modules/html5-qrcode/html5-qrcode.min.js',
);

test.use({
  ignoreHTTPSErrors: true,
  geolocation: { latitude: -6.2215, longitude: 106.8055 },
  permissions: ['geolocation', 'camera'],
});

async function loginAsAdmin(page: Page) {
  await page.goto(`${PWA_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#pwa-login-username').fill(ADMIN_USER);
  await page.locator('#pwa-login-password').fill(ADMIN_PASS);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url: URL) => !url.pathname.includes('/login'), { timeout: 20000 });
}

test.describe('Opsi B: Data Induk Checkpoint QR, Detail Lokasi & Real QR Scan E2E', () => {
  test.setTimeout(120000);

  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('Full E2E: Area Detail -> Locked Add Checkpoint -> Master Filter/Edit -> Print & Real QR Decode -> Patrol Scan -> Soft Delete -> Mobile Check', async ({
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

    // 1. Navigate to /lokasi and verify Opsi B switcher
    await page.goto(`${PWA_URL}/lokasi`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Daftar Area & Konfigurasi Shift/i }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[aria-label="Memuat daftar area"]')).toBeHidden({ timeout: 20000 });

    const firstAreaLink = page.locator('tbody tr td:nth-child(2) a').first();
    await expect(firstAreaLink).toBeVisible();
    const firstAreaName = (await firstAreaLink.innerText()).trim();
    await firstAreaLink.click();

    // 2. Verify /lokasi/detail/:siteId route & locked-site checkpoint creation
    await page.waitForURL(/\/lokasi\/detail\/[^/]+$/, { timeout: 15000 });
    const detailUrl = page.url();
    const siteIdMatch = detailUrl.match(/\/lokasi\/detail\/([^/?#]+)/);
    expect(siteIdMatch).not.toBeNull();
    const activeSiteId = siteIdMatch![1];

    await expect(page.getByRole('button', { name: /Pos Checkpoint QR/i })).toBeVisible({
      timeout: 15000,
    });

    const addInAreaBtn = page
      .getByRole('button', { name: /\+ Tambah Checkpoint di Area Ini/i })
      .first();
    await expect(addInAreaBtn).toBeVisible();
    await addInAreaBtn.click();

    await expect(page.getByRole('dialog')).toBeVisible();
    const siteSelect = page.locator('#cp-site-id');
    await expect(siteSelect).toBeDisabled();
    await expect(siteSelect).toHaveValue(activeSiteId);

    // Verify locked 3 division choices
    const categoryOptions = await page.locator('#cp-category option').allTextContents();
    expect(categoryOptions).toEqual([
      'Security (Satpam)',
      'Cleaning Service',
      'Driver (Logistik)',
    ]);

    // Verify auto-generated read-only token
    const tokenInput = page.locator('#cp-qr-token');
    await expect(tokenInput).toHaveAttribute('readonly', '');
    const generatedToken = (await tokenInput.inputValue()).trim();
    expect(generatedToken).toMatch(/^QR-/);

    const uniqueTag = Date.now().toString().slice(-4);
    const cpName = `Pos E2E Gerbang ${uniqueTag}`;
    const cpLocation = 'Gerbang Tes Utara';
    const cpTaskInitial = 'Periksa segel gerbang dan lampu perimeter';
    const cpTaskUpdated = 'Periksa segel gerbang, CCTV, dan buku tamu E2E';

    await page.locator('#cp-category').selectOption('Security');
    await page.locator('#cp-name').fill(cpName);
    await page.locator('#cp-location-detail').fill(cpLocation);
    await page.locator('#cp-task-description').fill(cpTaskInitial);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '07-checkpoint-form-modal.png'),
      fullPage: false,
    });
    await page.getByRole('button', { name: 'Simpan Checkpoint' }).click();

    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15000 });
    await expect(page.getByText(cpName).first()).toBeVisible({ timeout: 15000 });

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-detail-area.png'),
      fullPage: true,
    });

    // 3. Navigate to /lokasi/checkpoint and test filtering + edit + print modals
    await page.goto(`${PWA_URL}/lokasi/checkpoint`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Daftar Titik Checkpoint & Stiker QR/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[aria-label="Memuat daftar checkpoint"]')).toBeHidden({
      timeout: 15000,
    });

    await page.locator('#filter-cp-site').selectOption(activeSiteId);
    await page.locator('#filter-cp-category').selectOption('Security');
    await page.getByLabel('Cari checkpoint QR').fill(cpName);

    const cpRow = page.locator('tbody tr', { hasText: cpName }).first();
    await expect(cpRow).toBeVisible({ timeout: 10000 });
    await expect(cpRow).toContainText(firstAreaName);
    await expect(cpRow).toContainText(generatedToken);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-checkpoint-list.png'),
      fullPage: true,
    });

    // Edit taskDescription and confirm qrCodeToken remains immutable
    await cpRow.getByRole('button', { name: `Edit ${cpName}` }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.locator('#cp-qr-token')).toHaveValue(generatedToken);
    await page.locator('#cp-task-description').fill(cpTaskUpdated);
    await page.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15000 });
    await expect(cpRow).toContainText(cpTaskUpdated);

    // 4. Open Batch A4 Print Modal
    await page.getByRole('button', { name: /Cetak Stiker QR A4/i }).click();
    await expect(page.locator('#batch-print-container')).toBeVisible();
    await expect(page.locator('#batch-print-container svg').first()).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-print-batch-a4.png'),
      fullPage: false,
    });
    await page.getByRole('button', { name: 'Tutup pratinjau cetak A4' }).click();
    await expect(page.locator('#batch-print-container')).toBeHidden();

    // 5. Open Single QR Print Modal & DECODE ACTUAL RENDERED PIXELS with html5-qrcode
    await cpRow.getByRole('button', { name: `Cetak QR ${cpName}` }).click();
    const printableCard = page.locator('#printable-single-qr');
    await expect(printableCard).toBeVisible();
    const qrSvgLocator = printableCard.locator('svg[data-qr-value]');
    await expect(qrSvgLocator).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-print-single-qr.png'),
      fullPage: false,
    });

    const qrPngBuffer = await qrSvgLocator.screenshot({ type: 'png' });
    const qrBase64 = qrPngBuffer.toString('base64');

    // Close modal before running scanFile helper in page context
    await page.getByRole('button', { name: 'Tutup modal cetak QR' }).click();
    await expect(printableCard).toBeHidden();

    await page.addScriptTag({ path: HTML5_QRCODE_BUNDLE });
    const decodedQrPayload = await page.evaluate(async (b64) => {
      const byteString = atob(b64);
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const file = new File([new Blob([ab], { type: 'image/png' })], 'qr-sticker.png', {
        type: 'image/png',
      });
      const div = document.createElement('div');
      div.id = 'e2e-qr-decoder-host';
      div.style.display = 'none';
      document.body.appendChild(div);
      const Html5QrcodeCtor = (window as any).Html5Qrcode;
      const decoder = new Html5QrcodeCtor('e2e-qr-decoder-host');
      const result = await decoder.scanFile(file, false);
      div.remove();
      return result;
    }, qrBase64);

    expect(decodedQrPayload).toContain('/patrol-scan?code=');
    expect(decodedQrPayload).toContain(encodeURIComponent(generatedToken));

    // 6. Navigate to the DECODED QR URL (/patrol-scan?code=...) and submit real patrol log
    await page.goto(decodedQrPayload, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: cpName })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(cpTaskUpdated)).toBeVisible({ timeout: 10000 });

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05-patrol-scan-resolved.png'),
      fullPage: true,
    });

    await page.getByRole('button', { name: 'Kirim Laporan' }).click();
    await expect(page.getByRole('heading', { name: 'Pos Terverifikasi!' })).toBeVisible({
      timeout: 15000,
    });

    // 7. Mobile viewport check (375x812) without horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${PWA_URL}/lokasi/checkpoint`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Daftar Titik Checkpoint & Stiker QR/i }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[aria-label="Memuat daftar checkpoint"]')).toBeHidden({
      timeout: 15000,
    });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '06-mobile-checkpoints.png'),
      fullPage: true,
    });

    // 8. Soft-delete the test checkpoint & confirm cleanup
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel('Cari checkpoint QR').fill(cpName);
    const rowToDelete = page.locator('tbody tr', { hasText: cpName }).first();
    await expect(rowToDelete).toBeVisible();
    await rowToDelete.getByRole('button', { name: `Hapus ${cpName}` }).click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await page.locator('#delete-checkpoint-admin-password').fill(ADMIN_PASS);
    await page.getByRole('button', { name: 'Nonaktifkan Checkpoint' }).click();
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15000 });
    await expect(page.locator('tbody tr', { hasText: cpName })).toHaveCount(0);

    // Confirm deleted checkpoint no longer resolves on /patrol-scan
    await page.goto(decodedQrPayload, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: cpName })).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
