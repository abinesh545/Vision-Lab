import { test, expect } from '@playwright/test';

test('mobile: navigation drawer opens and navigates', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const dialog = page.getByRole('dialog', { name: 'Navigation' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('link', { name: 'Calculators' }).click();
  await expect(page.locator('main h1')).toContainText('calculator');
  await expect(dialog).toBeHidden();
});

test('mobile: no horizontal page overflow on key pages', async ({ page }) => {
  for (const r of ['./', './#/learn/m15', './#/calculators/bandwidth', './#/simulators/stereo']) {
    await page.goto(r);
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, r).toBeLessThanOrEqual(1);
  }
});
