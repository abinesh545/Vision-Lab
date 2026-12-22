import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const r of ['./', './#/learn/m06', './#/learn/m18', './#/learn/m25', './#/calculators', './#/calculators/adc', './#/calculators/uncertainty-budget', './#/simulators', './#/simulators/optical-bench', './#/simulators/sensor', './#/simulators/bayer', './#/simulators/memory', './#/simulators/usb', './#/simulators/stereo', './#/simulators/laser-profile', './#/simulators/bandwidth-pipeline', './#/playground', './#/formulas', './#/troubleshooting', './#/glossary', './#/flashcards', './#/revision', './#/notes', './#/history', './#/graph', './#/settings']) {
  test(`accessibility (axe, WCAG A/AA) ${r}`, async ({ page }) => {
    await page.goto(r);
    await page.waitForTimeout(500);
    const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).disableRules(['color-contrast']).analyze();
    const serious = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} — ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`colour contrast (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('visionlab:theme', t), theme);
    await page.goto('./#/learn/m01');
    await page.waitForTimeout(500);
    const res = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    const nodes = res.violations.flatMap((v) => v.nodes);
    expect(nodes.length, nodes.slice(0, 5).map((n) => n.target.join(' ') + ' ' + n.failureSummary).join('\n')).toBeLessThanOrEqual(3);
  });
}

test('offline: app shell and content load from the service-worker cache', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  // visit a lazy chunk once so it is definitely precached/used
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /VisionLab — Machine Vision Engineering/ })).toBeVisible();
  await page.goto('./#/learn/m20');
  await expect(page.locator('article h1')).toBeVisible();
  await page.goto('./#/simulators/stereo');
  await expect(page.locator('main h1')).toContainText('Stereo');
  await context.setOffline(false);
});
