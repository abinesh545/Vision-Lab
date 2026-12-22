import { test, expect } from '@playwright/test';
import { trackErrors } from './helpers';

const SIMS = ['optical-bench', 'sensor', 'bayer', 'memory', 'usb', 'stereo', 'laser-profile', 'bandwidth-pipeline'];

for (const id of SIMS) {
  test(`simulator ${id}: renders and every range control responds`, async ({ page }) => {
    const t = trackErrors(page);
    await page.goto(`./#/simulators/${id}`);
    await expect(page.locator('main h1')).toBeVisible();
    await page.waitForTimeout(300);
    const sliders = page.locator('main input[type=range]');
    const n = await sliders.count();
    for (let i = 0; i < n; i++) {
      const s = sliders.nth(i);
      if (!(await s.isVisible()) || (await s.isDisabled())) continue;
      await s.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('End');
      await page.keyboard.press('Home');
    }
    const selects = page.locator('main select');
    for (let i = 0; i < (await selects.count()); i++) {
      const sel = selects.nth(i);
      if (!(await sel.isVisible())) continue;
      const opts = await sel.locator('option').allInnerTexts();
      if (opts.length > 1) await sel.selectOption({ index: opts.length - 1 });
    }
    await page.waitForTimeout(200);
    t.assertClean();
  });
}

test('usb simulator recovers the transmitted bytes', async ({ page }) => {
  await page.goto('./#/simulators/usb');
  await expect(page.locator('main')).toContainText(/match|recovered/i);
});
