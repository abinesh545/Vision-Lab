/**
 * Unit conversion and formatting helpers.
 *
 * Conventions (IEC 80000-13):
 *   decimal: kB = 1e3 B, MB = 1e6 B, GB = 1e9 B, TB = 1e12 B
 *   binary:  KiB = 2^10 B, MiB = 2^20 B, GiB = 2^30 B, TiB = 2^40 B
 *   bit rates are always decimal: Mbps = 1e6 bit/s, Gbps = 1e9 bit/s
 */

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export type UnitSystem = 'decimal' | 'binary';

export const DECIMAL = { k: 1e3, M: 1e6, G: 1e9, T: 1e12 } as const;
export const BINARY = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4 } as const;

export const BYTE_UNITS: Record<string, number> = {
  B: 1,
  kB: 1e3,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4,
};

export const BIT_RATE_UNITS: Record<string, number> = {
  'bit/s': 1,
  kbps: 1e3,
  Mbps: 1e6,
  Gbps: 1e9,
};

/** Throws ValidationError when value is not a finite number. */
export function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${name} must be a finite number.`);
  }
  return value;
}

export function requirePositive(value: number, name: string): number {
  requireFinite(value, name);
  if (value <= 0) throw new ValidationError(`${name} must be greater than zero.`);
  return value;
}

export function requireNonNegative(value: number, name: string): number {
  requireFinite(value, name);
  if (value < 0) throw new ValidationError(`${name} must not be negative.`);
  return value;
}

export function requireInteger(value: number, name: string, min = 1): number {
  requireFinite(value, name);
  if (!Number.isInteger(value)) throw new ValidationError(`${name} must be a whole number.`);
  if (value < min) throw new ValidationError(`${name} must be at least ${min}.`);
  return value;
}

export function requireRange(value: number, name: string, min: number, max: number): number {
  requireFinite(value, name);
  if (value < min || value > max) throw new ValidationError(`${name} must be between ${min} and ${max}.`);
  return value;
}

export function toBytes(value: number, unit: string): number {
  const f = BYTE_UNITS[unit];
  if (f === undefined) throw new ValidationError(`Unknown byte unit "${unit}".`);
  return value * f;
}

export function fromBytes(bytes: number, unit: string): number {
  const f = BYTE_UNITS[unit];
  if (f === undefined) throw new ValidationError(`Unknown byte unit "${unit}".`);
  return bytes / f;
}

/** Round to significant digits without exponential notation for normal magnitudes. */
export function sig(value: number, digits = 4): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e15 || abs < 1e-6) return value.toExponential(digits - 1);
  const p = Number(value.toPrecision(digits));
  return p.toLocaleString('en-US', { maximumFractionDigits: 12, useGrouping: abs >= 1e4 });
}

/** Format a byte count in the requested unit system, picking a readable prefix. */
export function formatBytes(bytes: number, system: UnitSystem = 'decimal', digits = 4): string {
  if (!Number.isFinite(bytes)) return '—';
  const abs = Math.abs(bytes);
  const units =
    system === 'decimal'
      ? ([['TB', 1e12], ['GB', 1e9], ['MB', 1e6], ['kB', 1e3]] as const)
      : ([['TiB', 1024 ** 4], ['GiB', 1024 ** 3], ['MiB', 1024 ** 2], ['KiB', 1024]] as const);
  for (const [u, f] of units) if (abs >= f) return `${sig(bytes / f, digits)} ${u}`;
  return `${sig(bytes, digits)} B`;
}

export function formatBitRate(bitsPerSecond: number, digits = 4): string {
  if (!Number.isFinite(bitsPerSecond)) return '—';
  const abs = Math.abs(bitsPerSecond);
  if (abs >= 1e9) return `${sig(bitsPerSecond / 1e9, digits)} Gbps`;
  if (abs >= 1e6) return `${sig(bitsPerSecond / 1e6, digits)} Mbps`;
  if (abs >= 1e3) return `${sig(bitsPerSecond / 1e3, digits)} kbps`;
  return `${sig(bitsPerSecond, digits)} bit/s`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞';
  if (seconds < 1e-3) return `${sig(seconds * 1e6, 4)} µs`;
  if (seconds < 1) return `${sig(seconds * 1e3, 4)} ms`;
  if (seconds < 120) return `${sig(seconds, 4)} s`;
  if (seconds < 7200) return `${sig(seconds / 60, 4)} min`;
  if (seconds < 172800) return `${sig(seconds / 3600, 4)} h`;
  return `${sig(seconds / 86400, 4)} days`;
}

export function formatLength(mm: number): string {
  const abs = Math.abs(mm);
  if (abs === 0) return '0 mm';
  if (abs < 1e-3) return `${sig(mm * 1e6, 4)} nm`;
  if (abs < 1) return `${sig(mm * 1e3, 4)} µm`;
  if (abs >= 1000) return `${sig(mm / 1000, 4)} m`;
  return `${sig(mm, 4)} mm`;
}
