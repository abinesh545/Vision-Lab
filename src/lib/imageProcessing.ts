/**
 * Real image-processing algorithms implemented in TypeScript so they run in
 * the browser (main thread or Web Worker) without external services.
 * Grayscale images are Uint8Array/Float32Array row-major; colour images are
 * RGBA Uint8ClampedArray as produced by CanvasRenderingContext2D.getImageData.
 */

export interface Gray {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface RGBA {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

export function toGray(img: RGBA): Gray {
  const { width, height, data } = img;
  const out = new Uint8Array(width * height);
  for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = clamp255(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  return { width, height, data: out };
}

export function grayToRGBA(g: Gray): RGBA {
  const out = new Uint8ClampedArray(g.width * g.height * 4);
  for (let j = 0, i = 0; j < g.data.length; j++, i += 4) {
    out[i] = out[i + 1] = out[i + 2] = g.data[j];
    out[i + 3] = 255;
  }
  return { width: g.width, height: g.height, data: out };
}

export function extractChannel(img: RGBA, ch: 0 | 1 | 2, tint = true): RGBA {
  const out = new Uint8ClampedArray(img.data.length);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = img.data[i + ch];
    if (tint) {
      out[i + ch] = v;
    } else out[i] = out[i + 1] = out[i + 2] = v;
    out[i + 3] = 255;
  }
  return { width: img.width, height: img.height, data: out };
}

export function histogram(img: RGBA): { r: number[]; g: number[]; b: number[]; l: number[] } {
  const r = new Array(256).fill(0), g = new Array(256).fill(0), b = new Array(256).fill(0), l = new Array(256).fill(0);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++;
    l[clamp255(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])]++;
  }
  return { r, g, b, l };
}

export function grayHistogram(g: Gray): number[] {
  const h = new Array(256).fill(0);
  for (const v of g.data) h[v]++;
  return h;
}

/** Otsu's method: threshold maximizing between-class variance. */
export function otsuThreshold(g: Gray): number {
  const h = grayHistogram(g);
  const total = g.data.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * h[i];
  let sumB = 0, wB = 0, best = 0, bestT = 0;
  for (let t = 0; t < 256; t++) {
    wB += h[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * h[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; bestT = t; }
  }
  return bestT;
}

/** Binary threshold: dst = 255 if src > t else 0 (OpenCV THRESH_BINARY semantics). */
export function threshold(g: Gray, t: number, invert = false): Gray {
  const out = new Uint8Array(g.data.length);
  for (let i = 0; i < out.length; i++) out[i] = (g.data[i] > t) !== invert ? 255 : 0;
  return { width: g.width, height: g.height, data: out };
}

/** Integral image for O(1) box sums. */
function integral(g: Gray): Float64Array {
  const { width: w, height: h } = g;
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 1; y <= h; y++) {
    let row = 0;
    for (let x = 1; x <= w; x++) {
      row += g.data[(y - 1) * w + (x - 1)];
      I[y * (w + 1) + x] = I[(y - 1) * (w + 1) + x] + row;
    }
  }
  return I;
}

/** Adaptive mean threshold: pixel > mean(block) − C → 255. */
export function adaptiveThreshold(g: Gray, blockSize: number, C: number, invert = false): Gray {
  const { width: w, height: h } = g;
  const r = Math.max(1, Math.floor(blockSize / 2));
  const I = integral(g);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const s = I[(y1 + 1) * (w + 1) + x1 + 1] - I[y0 * (w + 1) + x1 + 1] - I[(y1 + 1) * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      out[y * w + x] = (g.data[y * w + x] > s / area - C) !== invert ? 255 : 0;
    }
  }
  return { width: w, height: h, data: out };
}

export function gaussianKernel(sigma: number): Float32Array {
  const r = Math.max(1, Math.ceil(3 * sigma));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}

/** Separable convolution on a single-channel float plane with clamp-to-edge borders. */
function convolveSeparable(src: Float32Array, w: number, h: number, k: Float32Array): Float32Array {
  const r = (k.length - 1) / 2;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))];
      tmp[y * w + x] = s;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let i = -r; i <= r; i++) s += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
      out[y * w + x] = s;
    }
  return out;
}

export function gaussianBlurRGBA(img: RGBA, sigma: number): RGBA {
  const { width: w, height: h } = img;
  const k = gaussianKernel(sigma);
  const out = new Uint8ClampedArray(img.data.length);
  for (let c = 0; c < 3; c++) {
    const plane = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) plane[i] = img.data[i * 4 + c];
    const res = convolveSeparable(plane, w, h, k);
    for (let i = 0; i < w * h; i++) out[i * 4 + c] = clamp255(res[i]);
  }
  for (let i = 0; i < w * h; i++) out[i * 4 + 3] = img.data[i * 4 + 3];
  return { width: w, height: h, data: out };
}

export function gaussianBlurGray(g: Gray, sigma: number): Float32Array {
  const plane = Float32Array.from(g.data);
  return convolveSeparable(plane, g.width, g.height, gaussianKernel(sigma));
}

/** Median filter with a square window (size odd), per channel, clamp-to-edge. */
export function medianBlurRGBA(img: RGBA, size: number): RGBA {
  const { width: w, height: h, data } = img;
  const r = Math.floor(size / 2);
  const out = new Uint8ClampedArray(data.length);
  const hist = new Uint16Array(256);
  const n = size * size;
  const half = Math.floor(n / 2);
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h; y++) {
      // Huang's sliding histogram along each row
      hist.fill(0);
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) hist[data[(Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, dx))) * 4 + c]]++;
      for (let x = 0; x < w; x++) {
        if (x > 0) {
          for (let dy = -r; dy <= r; dy++) {
            const yy = Math.min(h - 1, Math.max(0, y + dy));
            hist[data[(yy * w + Math.min(w - 1, Math.max(0, x - r - 1))) * 4 + c]]--;
            hist[data[(yy * w + Math.min(w - 1, Math.max(0, x + r))) * 4 + c]]++;
          }
        }
        let acc = 0, m = 0;
        for (; m < 256; m++) { acc += hist[m]; if (acc > half) break; }
        out[(y * w + x) * 4 + c] = m;
      }
    }
  }
  for (let i = 3; i < data.length; i += 4) out[i] = data[i];
  return { width: w, height: h, data: out };
}

export interface Gradient {
  gx: Float32Array;
  gy: Float32Array;
  mag: Float32Array;
}

/** 3×3 Sobel gradients with clamp-to-edge borders. */
export function sobel(src: ArrayLike<number>, w: number, h: number): Gradient {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h), mag = new Float32Array(w * h);
  const at = (x: number, y: number) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x + 1, y - 1);
      const d = at(x - 1, y), f = at(x + 1, y);
      const g = at(x - 1, y + 1), hh = at(x, y + 1), k = at(x + 1, y + 1);
      const sx = c + 2 * f + k - a - 2 * d - g;
      const sy = g + 2 * hh + k - a - 2 * b - c;
      const i = y * w + x;
      gx[i] = sx; gy[i] = sy; mag[i] = Math.hypot(sx, sy);
    }
  return { gx, gy, mag };
}

export function sobelImage(g: Gray): Gray {
  const { mag } = sobel(g.data, g.width, g.height);
  let max = 1;
  for (const v of mag) if (v > max) max = v;
  const out = new Uint8Array(mag.length);
  for (let i = 0; i < mag.length; i++) out[i] = clamp255((mag[i] / max) * 255);
  return { width: g.width, height: g.height, data: out };
}

/** Canny: Gaussian → Sobel → non-maximum suppression → double threshold + hysteresis. */
export function canny(g: Gray, low: number, high: number, sigma = 1.4): Gray {
  const { width: w, height: h } = g;
  const blurred = sigma > 0 ? gaussianBlurGray(g, sigma) : Float32Array.from(g.data);
  const { gx, gy, mag } = sobel(blurred, w, h);
  const nms = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const m = mag[i];
      if (m === 0) continue;
      let angle = (Math.atan2(gy[i], gx[i]) * 180) / Math.PI;
      if (angle < 0) angle += 180;
      let a: number, b: number;
      if (angle < 22.5 || angle >= 157.5) { a = mag[i - 1]; b = mag[i + 1]; }
      else if (angle < 67.5) { a = mag[i - w + 1]; b = mag[i + w - 1]; }
      else if (angle < 112.5) { a = mag[i - w]; b = mag[i + w]; }
      else { a = mag[i - w - 1]; b = mag[i + w + 1]; }
      if (m >= a && m >= b) nms[i] = m;
    }
  const out = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let i = 0; i < nms.length; i++) if (nms[i] >= high) { out[i] = 255; stack.push(i); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w, y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!out[j] && nms[j] >= low) { out[j] = 255; stack.push(j); }
      }
  }
  return { width: w, height: h, data: out };
}

export type MorphOp = 'erode' | 'dilate' | 'open' | 'close';

function morph1(g: Gray, size: number, erode: boolean): Gray {
  const { width: w, height: h } = g;
  const r = Math.floor(size / 2);
  // separable min/max for a square structuring element
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = erode ? 255 : 0;
      for (let i = -r; i <= r; i++) {
        const s = g.data[y * w + Math.min(w - 1, Math.max(0, x + i))];
        v = erode ? Math.min(v, s) : Math.max(v, s);
      }
      tmp[y * w + x] = v;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = erode ? 255 : 0;
      for (let i = -r; i <= r; i++) {
        const s = tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x];
        v = erode ? Math.min(v, s) : Math.max(v, s);
      }
      out[y * w + x] = v;
    }
  return { width: w, height: h, data: out };
}

export function morphology(g: Gray, op: MorphOp, size: number, iterations = 1): Gray {
  let cur = g;
  for (let it = 0; it < iterations; it++) {
    if (op === 'erode') cur = morph1(cur, size, true);
    else if (op === 'dilate') cur = morph1(cur, size, false);
    else if (op === 'open') cur = morph1(morph1(cur, size, true), size, false);
    else cur = morph1(morph1(cur, size, false), size, true);
  }
  return cur;
}

export interface Blob {
  label: number;
  area: number;
  bbox: { x: number; y: number; w: number; h: number };
  centroid: { x: number; y: number };
  perimeterPixels: number;
}

/** 8-connected component labelling (two-pass, union-find) of non-zero pixels, plus boundary mask. */
export function connectedComponents(bin: Gray, minArea = 1): { labels: Int32Array; blobs: Blob[]; boundary: Uint8Array } {
  const { width: w, height: h, data } = bin;
  const labels = new Int32Array(w * h);
  const parent: number[] = [0];
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };
  let next = 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!data[i]) continue;
      const neigh: number[] = [];
      if (x > 0 && labels[i - 1]) neigh.push(labels[i - 1]);
      if (y > 0) {
        if (labels[i - w]) neigh.push(labels[i - w]);
        if (x > 0 && labels[i - w - 1]) neigh.push(labels[i - w - 1]);
        if (x < w - 1 && labels[i - w + 1]) neigh.push(labels[i - w + 1]);
      }
      if (!neigh.length) { parent.push(next); labels[i] = next++; }
      else {
        const m = Math.min(...neigh);
        labels[i] = m;
        for (const n of neigh) union(m, n);
      }
    }
  const stats = new Map<number, { area: number; minX: number; minY: number; maxX: number; maxY: number; sx: number; sy: number; per: number }>();
  const boundary = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!labels[i]) continue;
      const l = find(labels[i]);
      labels[i] = l;
      let s = stats.get(l);
      if (!s) { s = { area: 0, minX: x, minY: y, maxX: x, maxY: y, sx: 0, sy: 0, per: 0 }; stats.set(l, s); }
      s.area++; s.sx += x; s.sy += y;
      if (x < s.minX) s.minX = x; if (x > s.maxX) s.maxX = x;
      if (y < s.minY) s.minY = y; if (y > s.maxY) s.maxY = y;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || !data[i - 1] || !data[i + 1] || !data[i - w] || !data[i + w];
      if (edge) { boundary[i] = 255; s.per++; }
    }
  const blobs: Blob[] = [];
  for (const [label, s] of stats)
    if (s.area >= minArea)
      blobs.push({ label, area: s.area, bbox: { x: s.minX, y: s.minY, w: s.maxX - s.minX + 1, h: s.maxY - s.minY + 1 }, centroid: { x: s.sx / s.area, y: s.sy / s.area }, perimeterPixels: s.per });
  blobs.sort((a, b) => b.area - a.area);
  return { labels, blobs, boundary };
}

export function crop(img: RGBA, x: number, y: number, w: number, h: number): RGBA {
  x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y));
  w = Math.max(1, Math.min(img.width - x, Math.floor(w))); h = Math.max(1, Math.min(img.height - y, Math.floor(h)));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) out.set(img.data.subarray(((y + row) * img.width + x) * 4, ((y + row) * img.width + x + w) * 4), row * w * 4);
  return { width: w, height: h, data: out };
}

/** Bilinear resize (pixel-centre aligned like OpenCV INTER_LINEAR). */
export function resize(img: RGBA, nw: number, nh: number): RGBA {
  nw = Math.max(1, Math.round(nw)); nh = Math.max(1, Math.round(nh));
  const out = new Uint8ClampedArray(nw * nh * 4);
  const sx = img.width / nw, sy = img.height / nh;
  for (let y = 0; y < nh; y++) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5);
    const y0 = Math.min(img.height - 1, Math.floor(fy)), y1 = Math.min(img.height - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < nw; x++) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5);
      const x0 = Math.min(img.width - 1, Math.floor(fx)), x1 = Math.min(img.width - 1, x0 + 1), tx = fx - x0;
      for (let c = 0; c < 4; c++) {
        const a = img.data[(y0 * img.width + x0) * 4 + c], b = img.data[(y0 * img.width + x1) * 4 + c];
        const cc = img.data[(y1 * img.width + x0) * 4 + c], d = img.data[(y1 * img.width + x1) * 4 + c];
        out[(y * nw + x) * 4 + c] = (a * (1 - tx) + b * tx) * (1 - ty) + (cc * (1 - tx) + d * tx) * ty;
      }
    }
  }
  return { width: nw, height: nh, data: out };
}

/** Absolute difference amplified, for visualizing compression artifacts. */
export function diffImage(a: RGBA, b: RGBA, gain = 8): { image: RGBA; mae: number; psnr: number } {
  const out = new Uint8ClampedArray(a.data.length);
  let se = 0, ae = 0, n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const d = a.data[i + c] - b.data[i + c];
      se += d * d; ae += Math.abs(d); n++;
      out[i + c] = Math.min(255, Math.abs(d) * gain);
    }
    out[i + 3] = 255;
  }
  const mse = se / n;
  return { image: { width: a.width, height: a.height, data: out }, mae: ae / n, psnr: mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse) };
}
