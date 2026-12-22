/** Object models and profile sampling for the laser line-scanner simulator. Units: mm. */
export type ShapeId = 'box' | 'cylinder' | 'ramp' | 'step' | 'slot';

export const SHAPES: { value: ShapeId; label: string }[] = [
  { value: 'box', label: 'Box (40 × 60 × 20 mm)' },
  { value: 'cylinder', label: 'Cylinder lying along X (Ø 30 mm)' },
  { value: 'ramp', label: 'Pyramid / ramp' },
  { value: 'step', label: 'Step block (3 steps)' },
  { value: 'slot', label: 'Block with 1 mm slot' },
];

/** Object occupies y ∈ [yStart, yStart + length]. Width in X is ±30 mm. */
export const OBJECT = { xHalf: 30, yStart: 20, length: 60 };

/** Height of the surface at (x, y). 0 = conveyor plane. */
export function heightAt(shape: ShapeId, x: number, y: number): number {
  const ly = y - OBJECT.yStart;
  if (ly < 0 || ly > OBJECT.length) return 0;
  switch (shape) {
    case 'box':
      return Math.abs(x) <= 20 ? 20 : 0;
    case 'cylinder': {
      const r = 15;
      if (Math.abs(x) > 28) return 0;
      // cylinder axis along X: height varies with y across its diameter, centred in the object
      const dy = ly - OBJECT.length / 2;
      return Math.abs(dy) <= r ? r + Math.sqrt(r * r - dy * dy) : 0;
    }
    case 'ramp': {
      const hx = Math.max(0, 25 - Math.abs(x));
      const hy = Math.max(0, OBJECT.length / 2 - Math.abs(ly - OBJECT.length / 2));
      return Math.min(hx, hy) * 0.8;
    }
    case 'step':
      return Math.abs(x) <= 25 ? 6 * (1 + Math.min(2, Math.floor(ly / 20))) : 0;
    case 'slot': {
      if (Math.abs(x) > 25) return 0;
      const slotCentre = 31.3; // deliberately not on a round grid
      return Math.abs(ly - slotCentre) <= 0.5 ? 2 : 15;
    }
  }
}

export interface Profile {
  y: number;
  points: { x: number; z: number }[];
}

/** Sample profiles: one every pitch = speed/frequency, across scanLength starting at y=0. */
export function sampleProfiles(shape: ShapeId, speedMmS: number, freqHz: number, scanLength: number, pointsPerProfile: number): Profile[] {
  const pitch = speedMmS / freqHz;
  const n = Math.min(20000, Math.floor(scanLength / pitch) + 1);
  const out: Profile[] = [];
  for (let i = 0; i < n; i++) {
    const y = i * pitch;
    const points: { x: number; z: number }[] = [];
    for (let j = 0; j < pointsPerProfile; j++) {
      const x = -40 + (80 * j) / (pointsPerProfile - 1);
      points.push({ x, z: heightAt(shape, x, y) });
    }
    out.push({ y, points });
  }
  return out;
}

/** Was the slot (low region) captured by at least one profile? */
export function slotDetected(profiles: Profile[]): boolean {
  return profiles.some((p) => p.points.some((q) => Math.abs(q.x) < 20 && q.z > 0 && q.z < 5));
}
