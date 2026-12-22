import { describe, it, expect } from 'vitest';
import * as Bay from '../../src/lib/bayer';
import * as IP from '../../src/lib/imageProcessing';

describe('bayer', () => {
  it('pattern lookup', () => {
    expect(Bay.cfaColor('RGGB', 0, 0)).toBe('R');
    expect(Bay.cfaColor('RGGB', 1, 1)).toBe('B');
    expect(Bay.cfaColor('BGGR', 0, 0)).toBe('B');
    expect(Bay.cfaColor('GRBG', 1, 0)).toBe('R');
    expect(Bay.cfaColor('GBRG', 0, 1)).toBe('R');
  });
  it('flat colour is reconstructed exactly by bilinear and nearest', () => {
    const w = 6, h = 6;
    const rgb = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) { rgb[i * 3] = 200; rgb[i * 3 + 1] = 100; rgb[i * 3 + 2] = 50; }
    const raw = Bay.mosaic(rgb, w, h, 'RGGB');
    expect(Bay.mae(Bay.demosaicBilinear(raw, w, h, 'RGGB'), rgb)).toBeCloseTo(0);
    expect(Bay.mae(Bay.demosaicNearest(raw, w, h, 'RGGB'), rgb)).toBeCloseTo(0);
  });
  it('bilinear green at a red site averages 4 neighbours', () => {
    const raw = new Float32Array([10, 20, 10, 20, 30, 40, 30, 40, 10, 20, 10, 20, 30, 40, 30, 40]);
    const e = Bay.bilinearExplain(raw, 4, 4, 'RGGB', 2, 2, 'G');
    expect(e.sources.length).toBe(4);
    expect(e.value).toBeCloseTo(25);
  });
  it('BT.601 gray', () => {
    expect(Bay.rgbToGray(255, 255, 255)).toBeCloseTo(255);
    const [y, cb, cr] = Bay.rgbToYCbCr(255, 0, 0);
    expect(y).toBeCloseTo(76.245);
    const back = Bay.yCbCrToRgb(y, cb, cr);
    expect(back[0]).toBeCloseTo(255, 1);
  });
});

function makeImg(w: number, h: number, f: (x: number, y: number) => number): IP.Gray {
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = f(x, y);
  return { width: w, height: h, data: d };
}

describe('image processing', () => {
  it('otsu splits a bimodal image', () => {
    const g = makeImg(20, 20, (x) => (x < 10 ? 40 : 200));
    const t = IP.otsuThreshold(g);
    expect(t).toBeGreaterThanOrEqual(40);
    expect(t).toBeLessThan(200);
  });
  it('threshold', () => {
    const g = makeImg(2, 1, (x) => (x ? 200 : 10));
    expect(Array.from(IP.threshold(g, 100).data)).toEqual([0, 255]);
    expect(Array.from(IP.threshold(g, 100, true).data)).toEqual([255, 0]);
  });
  it('gaussian kernel sums to 1', () => {
    expect(IP.gaussianKernel(2).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('median removes salt noise', () => {
    const d = new Uint8ClampedArray(5 * 5 * 4).fill(50);
    d[(2 * 5 + 2) * 4] = 255;
    const r = IP.medianBlurRGBA({ width: 5, height: 5, data: d }, 3);
    expect(r.data[(2 * 5 + 2) * 4]).toBe(50);
  });
  it('sobel responds to vertical edge only in gx', () => {
    const g = makeImg(5, 5, (x) => (x < 2 ? 0 : 100));
    const s = IP.sobel(g.data, 5, 5);
    expect(s.gx[2 * 5 + 2]).toBeGreaterThan(0);
    expect(s.gy[2 * 5 + 2]).toBe(0);
  });
  it('canny finds a thin edge', () => {
    const g = makeImg(20, 20, (x) => (x < 10 ? 0 : 255));
    const e = IP.canny(g, 20, 60, 1);
    const row = Array.from(e.data.slice(10 * 20, 11 * 20));
    expect(row.filter((v) => v).length).toBeGreaterThanOrEqual(1);
    expect(row.filter((v) => v).length).toBeLessThanOrEqual(2);
  });
  it('erode then dilate (open) removes single pixel', () => {
    const g = makeImg(7, 7, (x, y) => (x === 3 && y === 3 ? 255 : 0));
    expect(IP.morphology(g, 'open', 3).data.some((v) => v)).toBe(false);
    expect(IP.morphology(g, 'dilate', 3).data.filter((v) => v).length).toBe(9);
  });
  it('connected components', () => {
    const g = makeImg(10, 10, (x, y) => ((x < 3 && y < 3) || (x > 5 && y > 5) ? 255 : 0));
    const r = IP.connectedComponents(g);
    expect(r.blobs.length).toBe(2);
    expect(r.blobs[0].area).toBe(16);
    expect(r.blobs[1].area).toBe(9);
    expect(r.blobs[1].centroid).toEqual({ x: 1, y: 1 });
  });
  it('U-shape merges labels via union-find', () => {
    const g = makeImg(5, 3, (x, y) => (x === 0 || x === 4 || y === 2 ? 255 : 0));
    expect(IP.connectedComponents(g).blobs.length).toBe(1);
  });
  it('resize and crop dims', () => {
    const img = { width: 4, height: 4, data: new Uint8ClampedArray(64).fill(9) };
    expect(IP.resize(img, 2, 3).data.length).toBe(24);
    expect(IP.crop(img, 1, 1, 2, 2).width).toBe(2);
  });
});
