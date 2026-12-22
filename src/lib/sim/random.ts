/** Deterministic PRNG and noise samplers for Monte-Carlo simulators. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

/** Poisson sample: Knuth for small means, normal approximation for mean > 50. */
export function poisson(mean: number, rng: () => number): number {
  if (mean <= 0) return 0;
  if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gaussian(rng)));
  const L = Math.exp(-mean);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > L);
  return k - 1;
}

export interface PixelNoiseParams {
  meanSignalE: number;
  readNoiseE: number;
  fullWellE: number;
  maxDn: number;
  /** DN per electron */
  gainDnPerE: number;
}

/** Simulate n frames of one pixel and return DN samples. */
export function simulatePixel(p: PixelNoiseParams, n: number, seed = 1): number[] {
  const rng = mulberry32(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const e = Math.min(p.fullWellE, poisson(p.meanSignalE, rng)) + p.readNoiseE * gaussian(rng);
    out.push(Math.max(0, Math.min(p.maxDn, Math.round(e * p.gainDnPerE))));
  }
  return out;
}

export function meanStd(xs: number[]): { mean: number; std: number } {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const v = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, xs.length - 1);
  return { mean, std: Math.sqrt(v) };
}
