import type { CalcInput, Values } from './types';
import { PIXEL_FORMATS, getPixelFormat } from '../lib/pixelFormats';
import { ValidationError, sig } from '../lib/units';

export const num = (v: Values, k: string): number => {
  const x = v[k];
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? Number(x) : NaN;
  if (!Number.isFinite(n)) throw new ValidationError(`"${k}" must be a number.`);
  return n;
};
export const str = (v: Values, k: string): string => String(v[k]);
export const bool = (v: Values, k: string): boolean => v[k] === true || v[k] === 'true';

export const s = sig;

export const formatOptions = PIXEL_FORMATS.map((p) => ({ value: p.id, label: `${p.label} — ${p.allocatedBits} bit/px` }));

export const formatInput = (def = 'Mono8', key = 'format', label = 'Pixel format'): CalcInput => ({
  key,
  label,
  type: 'select',
  default: def,
  options: formatOptions,
  help: 'PFNC name; allocated bits per pixel determines storage.',
});

export const bppOf = (id: string) => getPixelFormat(id).allocatedBits;

export const byteUnitOptions = ['B', 'kB', 'MB', 'GB', 'TB', 'KiB', 'MiB', 'GiB', 'TiB'].map((u) => ({ value: u, label: u }));

export const widthInput = (d = 2448): CalcInput => ({ key: 'width', label: 'Width', unit: 'px', default: d, min: 1, step: 1 });
export const heightInput = (d = 2048): CalcInput => ({ key: 'height', label: 'Height', unit: 'px', default: d, min: 1, step: 1 });

/** Escape a plain number string for KaTeX (thousands separators). */
export const t = (n: number, d = 5) => s(n, d).replace(/,/g, '{,}');
