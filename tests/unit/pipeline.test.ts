import { describe, it, expect } from 'vitest';
import { runPipeline } from '../../src/workers/pipeline';

describe('image pipeline (worker logic)', () => {
  const w = 40, h = 30;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const v = x > 10 && x < 30 && y > 8 && y < 22 ? 220 : 20; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
  it('otsu + contours finds the rectangle', () => {
    const r = runPipeline({ width: w, height: h, data }, [{ op: 'gaussian', sigma: 0.8 }, { op: 'otsu', invert: false }, { op: 'contours', minArea: 10 }]);
    expect(r.blobs).toHaveLength(1);
    expect(r.blobs![0].bbox.w).toBeGreaterThanOrEqual(18);
    expect(r.log.some((l) => l.startsWith('Otsu threshold'))).toBe(true);
  });
  it('crop and resize change dimensions', () => {
    const r = runPipeline({ width: w, height: h, data }, [{ op: 'crop', x: 5, y: 5, w: 20, h: 10 }, { op: 'resize', scale: 0.5 }]);
    expect([r.image.width, r.image.height]).toEqual([10, 5]);
  });
  it('does not mutate the source', () => {
    const copy = new Uint8ClampedArray(data);
    runPipeline({ width: w, height: h, data }, [{ op: 'gray' }, { op: 'canny', low: 10, high: 40, sigma: 1 }, { op: 'morph', kind: 'close', size: 3, iterations: 2 }]);
    expect(data).toEqual(copy);
  });
});
