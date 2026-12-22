import { test, expect } from '@playwright/test';
import { trackErrors } from './helpers';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';

function makePng(w: number, h: number): string {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const v = x > w / 3 && x < (2 * w) / 3 && y > h / 3 && y < (2 * h) / 3 ? 230 : 30; raw[o] = v; raw[o + 1] = v; raw[o + 2] = v; } }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  const p = path.join(os.tmpdir(), `vl-test-${w}x${h}.png`);
  fs.writeFileSync(p, png);
  return p;
}

test('upload an image, show real dimensions, run a pipeline and find one blob', async ({ page }) => {
  const t = trackErrors(page);
  await page.goto('./#/playground');
  await page.getByTestId('file-input').setInputFiles(makePng(120, 90));
  const info = page.getByTestId('image-info');
  await expect(info).toContainText('120 × 90');
  await expect(info).toContainText('0.0108 MP');
  const add = page.getByLabel('Operation to add');
  for (const op of ['otsu', 'contours']) { await add.selectOption(op); await page.getByRole('button', { name: 'Add operation' }).click(); }
  await expect(page.getByText(/Blob analysis \(1\)/)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('pre')).toContainText('Otsu threshold');
  t.assertClean();
});

test('compression lab produces a real JPEG size and PSNR', async ({ page }) => {
  await page.goto('./#/playground');
  await page.getByRole('button', { name: 'Use sample image' }).click();
  await page.getByRole('tab', { name: 'Compression lab' }).click();
  const r = page.getByTestId('compression-results');
  await expect(r).toContainText('image/jpeg', { timeout: 10_000 });
  await expect(r).toContainText('PSNR');
  await expect(r).toContainText(/dB/);
});

test('raw decoder decodes Mono12p buffer', async ({ page }) => {
  await page.goto('./#/playground');
  await page.getByRole('tab', { name: 'RAW buffer decoder' }).click();
  await expect(page.getByText(/Used 48 of 48 bytes/)).toBeVisible();
  await page.getByLabel('Hex bytes').fill('ZZ');
  await expect(page.getByRole('alert')).toContainText('Invalid byte');
});
