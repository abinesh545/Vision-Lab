import type { Chapter, Domain } from './types';

const modules = import.meta.glob<{ default: Chapter }>('./chapters/m*.ts', { eager: true });

export const chapters: Chapter[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.module - b.module);

export const chapterById = new Map(chapters.map((c) => [c.id, c]));

export const DOMAIN_ORDER: Domain[] = [
  'Light & Illumination',
  'Optics',
  'Sensor & Conversion',
  'Colour & Image Data',
  'Acquisition & Bandwidth',
  'Camera Hardware & Interfaces',
  '3D Measurement',
  'Software & Algorithms',
  'Case Studies',
];

export const chaptersByDomain = DOMAIN_ORDER.map((d) => ({ domain: d, chapters: chapters.filter((c) => c.domain === d) })).filter((g) => g.chapters.length);

/** Strip markdown/LaTeX for search indexing and previews. */
export function plain(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]*\$/g, ' ')
    .replace(/[#>*_`|[\]()!-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
