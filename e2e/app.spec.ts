import { expect, test } from '@playwright/test';

test.describe('GOO CONVERT FILE End-to-End Browser Verification', () => {
  test('renders 21-Tool PDF Power Suite, toggles EN / Hindi, and verifies clean permalinks', async ({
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

    // Verify the 21-Tool PDF & Document Power Suite renders cleanly with distinct signs
    await expect(page.getByRole('heading', { name: /Complete PDF & Document Power Suite/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Compress PDF' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Merge PDFs' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Protect PDF' }).first()).toBeVisible();

    // Verify 1-click English / Hindi switcher works live
    await page.getByRole('button', { name: 'हिन्दी' }).click();
    await expect(page.locator('h1')).toContainText('ब्राउज़र');
    await page.getByRole('button', { name: 'EN' }).click();
    await expect(page.locator('h1')).toContainText('Browser');

    // Navigate to verified tools catalog (/converters/)
    await page.goto('/converters/');
    await expect(page.getByRole('button', { name: /TXT to PDF/i }).first()).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('converts TXT to PDF and displays active Monetag partner offers post-conversion without blocking Download', async ({
    page,
  }) => {
    await page.goto('/converters/txt-to-pdf/');
    await expect(page.locator('h1')).toContainText(/TXT to PDF/i);

    const textarea = page.locator('textarea');
    await expect(textarea).toBeVisible();
    await textarea.fill('Playwright E2E TXT to PDF real browser verification line.');

    await page.getByRole('button', { name: 'Convert Now' }).click();
    await expect(page.getByText(/pasted-input\.pdf/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Download/i }).first()).toBeVisible();

    // Verify Monetag partner banners are active right after conversion with exact links
    await expect(page.locator('a[href="https://uplcm.com/4/10649860"]').first()).toBeVisible();
    await expect(page.locator('a[href="https://uplcm.com/4/10649566"]').first()).toBeVisible();
  });

  test('loads Protect PDF studio & resolves alias /converters/merge-pdfs/ -> /converters/merge-pdf/', async ({
    page,
  }) => {
    await page.goto('/converters/protect-pdf/');
    await expect(page.locator('h1')).toContainText('Protect PDF');
    await expect(page.getByPlaceholder(/Enter open password/i)).toBeVisible();

    // Verify clean permalink alias redirect
    await page.goto('/converters/merge-pdfs/');
    await expect(page).toHaveURL(/\/converters\/merge-pdf\/?$/);
    await expect(page.locator('h1')).toContainText('Merge PDFs');
  });

  test('verifies mobile viewport layout stays clean without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const routePath of ['/', '/converters/', '/converters/txt-to-pdf/', '/converters/protect-pdf/']) {
      await page.goto(routePath);
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 2;
      });
      expect(hasOverflow, `Unexpected horizontal overflow on ${routePath}`).toBe(false);
    }
  });
});
