import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';

test.describe('Unified v2 App Smoke Tests', () => {
  test('Login page renders cleanly without .php redirects', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    expect(page.url()).not.toContain('.php');
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test('Mobile viewport (375x812) has no horizontal overflow on login', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE_URL}/login`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});
