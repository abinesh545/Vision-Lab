/**
 * Bayer CFA sampling and demosaicing (nearest-neighbour and bilinear).
 * Images are row-major arrays; RGB images are interleaved [R,G,B,...].
 */
import { ValidationError } from './units';

export type BayerPattern = 'RGGB' | 'BGGR' | 'GRBG' | 'GBRG';
export type Channel = 'R' | 'G' | 'B';

export function cfaColor(pattern: BayerPattern, x: number, y: number): Channel {
  return pattern[(y & 1) * 2 + (x & 1)] as Channel;
}

const CH_INDEX: Record<Channel, number> = { R: 0, G: 1, B: 2 };

/** Sample an RGB image through a colour filter array: one value per photosite. */
export function mosaic(rgb: ArrayLike<number>, width: number, height: number, pattern: BayerPattern): Float32Array {
  if (rgb.length !== width * height * 3) throw new ValidationError('RGB buffer size does not match width × height × 3.');
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) out[y * width + x] = rgb[(y * width + x) * 3 + CH_INDEX[cfaColor(pattern, x, y)]];
  return out;
}

const clampI = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Nearest-neighbour (2×2 block replication): each 2×2 CFA cell yields one R,
 * one B and the mean of its two G samples, copied to all four pixels.
 */
export function demosaicNearest(raw: ArrayLike<number>, width: number, height: number, pattern: BayerPattern): Float32Array {
  const out = new Float32Array(width * height * 3);
  for (let by = 0; by < height; by += 2) {
    for (let bx = 0; bx < width; bx += 2) {
      let r = 0, g = 0, b = 0, gn = 0;
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const x = clampI(bx + dx, 0, width - 1);
          const y = clampI(by + dy, 0, height - 1);
          const v = raw[y * width + x];
          const c = cfaColor(pattern, bx + dx, by + dy);
          if (c === 'R') r = v;
          else if (c === 'B') b = v;
          else { g += v; gn++; }
        }
      g = gn ? g / gn : 0;
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const x = bx + dx, y = by + dy;
          if (x >= width || y >= height) continue;
          const i = (y * width + x) * 3;
          out[i] = r; out[i + 1] = g; out[i + 2] = b;
        }
    }
  }
  return out;
}

/**
 * Bilinear demosaicing: for each pixel, every missing channel is the mean of
 * the same-colour samples in its 3×3 neighbourhood (edges are mirrored by clamping).
 */
export function demosaicBilinear(raw: ArrayLike<number>, width: number, height: number, pattern: BayerPattern): Float32Array {
  const out = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sums = [0, 0, 0];
      const counts = [0, 0, 0];
      const own = cfaColor(pattern, x, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const sx = x + dx, sy = y + dy;
          if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
          const c = CH_INDEX[cfaColor(pattern, sx, sy)];
          sums[c] += raw[sy * width + sx];
          counts[c]++;
        }
      const i = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) out[i + c] = counts[c] ? sums[c] / counts[c] : 0;
      out[i + CH_INDEX[own]] = raw[y * width + x];
    }
  }
  return out;
}

/** Explain how a channel value at (x,y) was computed by bilinear demosaicing. */
export function bilinearExplain(raw: ArrayLike<number>, width: number, height: number, pattern: BayerPattern, x: number, y: number, ch: Channel): { sources: { x: number; y: number; v: number }[]; value: number; measured: boolean } {
  if (cfaColor(pattern, x, y) === ch) return { sources: [{ x, y, v: raw[y * width + x] }], value: raw[y * width + x], measured: true };
  const sources: { x: number; y: number; v: number }[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const sx = x + dx, sy = y + dy;
      if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
      if (cfaColor(pattern, sx, sy) === ch) sources.push({ x: sx, y: sy, v: raw[sy * width + sx] });
    }
  const value = sources.reduce((a, s) => a + s.v, 0) / (sources.length || 1);
  return { sources, value, measured: false };
}

/** ITU-R BT.601 luma weights (as used by OpenCV cvtColor RGB2GRAY). */
export function rgbToGray(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** BT.601 full-range (JFIF) RGB → YCbCr for 8-bit values. */
export function rgbToYCbCr(r: number, g: number, b: number): [number, number, number] {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return [y, cb, cr];
}

export function yCbCrToRgb(y: number, cb: number, cr: number): [number, number, number] {
  return [y + 1.402 * (cr - 128), y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128), y + 1.772 * (cb - 128)];
}

/** Mean absolute error between two equal-length arrays. */
export function mae(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new ValidationError('Arrays differ in length.');
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
}
