import { expect, test } from '@playwright/test';

test.describe('GOO CONVERT FILE End-to-End Browser Verification', () => {
  test('renders Pink & Yellow Obsidian Dark workspace, toggles EN / Hindi, and navigates /converters/', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByText('GOO CONVERT FILE').first()).toBeVisible();

    // Verify dual-mode workspace elements exist
    await expect(page.getByRole('button', { name: /Paste \/ Type Text/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Choose File/i })).toBeVisible();

    // Verify 1-click English / Hindi switcher works live
    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await expect(page.locator('h1')).toContainText('ब्राउज़र');
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('h1')).toContainText('Browser');

    // Navigate to verified tools catalog (/converters/) and check screenshot-style ToolCard buttons
    await page.goto('/converters/');
    await expect(page.getByRole('button', { name: /TXT to PDF/i }).first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('converts pasted text directly in /converters/txt-to-pdf/ workspace with real PDF output', async ({
    page,
  }) => {
    await page.goto('/converters/txt-to-pdf/');
    await expect(page.getByRole('heading', { name: /TXT to PDF/i })).toBeVisible();

    const textarea = page.locator('textarea');
    await expect(textarea).toBeVisible();
    await textarea.fill('Playwright E2E TXT to PDF real browser verification line.');

    await page.getByRole('button', { name: 'Convert Now' }).click();
    await expect(page.getByText(/pasted-input\.pdf/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Download/i }).first()).toBeVisible();
  });

  test('verifies mobile viewport layout stays clean without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const routePath of ['/', '/converters/', '/converters/txt-to-pdf/']) {
      await page.goto(routePath);
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 2;
      });
      expect(hasOverflow, `Unexpected horizontal overflow on ${routePath}`).toBe(false);
    }
  });
});
