import { test, expect } from '@playwright/test';
import { trackErrors } from './helpers';

const IDS = ['res-mp','mp-mb','mb-mp','pixel-count','raw-size','packed-unpacked','adc','compression-ratio','compression-percent','kb-per-mp','jpeg-estimate','fps-interval','bandwidth','multi-camera-bandwidth','storage','recording-time','disk-throughput','focal-length','fov','working-distance','magnification','pixel-mm','spatial-sampling','motion-blur','stereo-depth','stereo-uncertainty','laser-pitch','laser-frequency','mipi-lane','uncertainty-budget'];

test('every calculator computes defaults and every preset', async ({ page }) => {
  test.setTimeout(240_000);
  const t = trackErrors(page);
  for (const id of IDS) {
    await page.goto(`./#/calculators/${id}`);
    const results = page.getByTestId('calc-results');
    await expect(results, id).toBeVisible();
    const presets = page.locator('section:has(h2:text("Presets")) button');
    const n = await presets.count();
    for (let i = 0; i < n; i++) {
      await presets.nth(i).click();
      await expect(results, `${id} preset ${i}`).toBeVisible();
      await expect(results).not.toContainText('NaN');
    }
    expect(await page.locator('.katex-error').count(), id).toBe(0);
  }
  t.assertClean();
});

test('ADC calculator: spec example gives 2048 and validation errors are shown', async ({ page }) => {
  await page.goto('./#/calculators/adc');
  await expect(page.getByTestId('calc-results')).toContainText('2048');
  await page.getByLabel(/Resolution/).fill('0');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel(/Resolution/).fill('12');
  await page.getByLabel('Mode', { exact: true }).selectOption('reverse');
  await expect(page.getByTestId('calc-results')).toContainText('Voltage interval');
});

test('calculator result can be logged to history and config saved', async ({ page }) => {
  await page.goto('./#/calculators/bandwidth');
  await page.getByRole('button', { name: 'Log' }).click();
  page.once('dialog', (d) => d.accept('My USB3 config'));
  await page.getByRole('button', { name: 'Save current' }).click();
  await expect(page.getByRole('button', { name: 'My USB3 config' }).first()).toBeVisible();
  await page.goto('./#/history');
  await expect(page.getByRole('link', { name: 'Camera bandwidth' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'My USB3 config' })).toBeVisible();
});

test('export downloads a JSON file', async ({ page }) => {
  await page.goto('./#/calculators/storage');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON' }).click()]);
  expect(dl.suggestedFilename()).toBe('storage.json');
});
