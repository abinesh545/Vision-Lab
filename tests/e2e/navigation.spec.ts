import { test, expect } from '@playwright/test';
import { trackErrors } from './helpers';

const ROUTES = ['', '#/graph', '#/calculators', '#/simulators', '#/playground', '#/formulas', '#/troubleshooting', '#/glossary', '#/flashcards', '#/revision', '#/notes', '#/history', '#/settings'];

test('dashboard renders under the /visionlab/ sub-path', async ({ page }) => {
  const t = trackErrors(page);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: /VisionLab — Machine Vision Engineering/ })).toBeVisible();
  await expect(page.getByText('From photons to pixels')).toBeVisible();
  t.assertClean();
});

for (const r of ROUTES) {
  test(`route ${r || '/'} renders without errors`, async ({ page }) => {
    const t = trackErrors(page);
    await page.goto('./' + r);
    await expect(page.locator('main h1').first()).toBeVisible();
    t.assertClean();
  });
}

test('all 25 chapters render with sections, quiz and references', async ({ page }) => {
  test.setTimeout(180_000);
  const t = trackErrors(page);
  for (let i = 1; i <= 25; i++) {
    const id = `m${String(i).padStart(2, '0')}`;
    await page.goto(`./#/learn/${id}`);
    await expect(page.locator('article h1')).toBeVisible();
    await expect(page.locator('#summary')).toBeVisible();
    await expect(page.locator('#references li').first()).toBeVisible();
    expect(await page.locator('article section').count()).toBeGreaterThan(8);
    // KaTeX rendered without parse errors shown in red
    expect(await page.locator('.katex-error').count(), `${id} katex errors`).toBe(0);
  }
  t.assertClean();
});

test('deep link survives refresh', async ({ page }) => {
  await page.goto('./#/learn/m07');
  await expect(page.locator('article h1')).toContainText(/Analog|ADC/i);
  await page.reload();
  await expect(page.locator('article h1')).toContainText(/Analog|ADC/i);
});

test('section deep link from system map', async ({ page }) => {
  await page.goto('./#/graph');
  await page.getByRole('button', { name: 'ADC (Hardware processing)' }).click();
  await page.getByRole('link', { name: /Open Module 7/ }).click();
  await expect(page).toHaveURL(/learn\/m07\?s=adc-architecture/);
  await expect(page.locator('#adc-architecture')).toBeVisible();
});

test('global search via keyboard', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('textbox', { name: 'Search query' });
  await expect(input).toBeFocused();
  await input.fill('bayer');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/(learn|calculators|simulators|formulas|glossary)/);
});

test('theme toggle persists across reloads', async ({ page }) => {
  await page.goto('./');
  const html = page.locator('html');
  const wasDark = (await html.getAttribute('class'))?.includes('dark') ?? false;
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  await page.reload();
  const isDark = (await html.getAttribute('class'))?.includes('dark') ?? false;
  expect(isDark).toBe(!wasDark);
});

test('unknown route shows not found', async ({ page }) => {
  await page.goto('./#/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});
