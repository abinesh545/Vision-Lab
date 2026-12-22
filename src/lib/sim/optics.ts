/** Paraxial thin-lens helpers for the optical bench simulator. Distances in mm, lens at x = 0. */
export interface BenchResult {
  real: boolean;
  /** image distance v (positive = right of lens, real). Negative for virtual image. Infinity when u = f */
  v: number;
  /** lateral magnification (signed, negative = inverted) */
  m: number;
  imageHeight: number;
  /** sensor position − image distance */
  defocus: number;
  /** blur-spot diameter on the sensor (mm) from similar triangles: A·|Δ|/v */
  coc: number;
  fNumber: number;
}

export function benchSolve(u: number, f: number, sensorX: number, aperture: number, objectHeight: number): BenchResult {
  const fNumber = f / aperture;
  if (Math.abs(u - f) < 1e-9) return { real: false, v: Infinity, m: Infinity, imageHeight: Infinity, defocus: Infinity, coc: Infinity, fNumber };
  const v = (u * f) / (u - f);
  const m = -v / u;
  const real = v > 0;
  const defocus = sensorX - v;
  const coc = real ? (aperture * Math.abs(defocus)) / v : Infinity;
  return { real, v, m, imageHeight: m * objectHeight, defocus, coc, fNumber };
}

/** y-coordinate at x of the straight line through (x1,y1),(x2,y2). */
export function lineY(x1: number, y1: number, x2: number, y2: number, x: number): number {
  return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
}
