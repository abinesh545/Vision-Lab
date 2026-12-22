import { chapters, plain } from '../content';
import { formulas } from '../content/formulas';
import { troubleshooting } from '../content/troubleshooting';
import { calculators } from '../calc/registry';
import { SIMULATORS } from '../sim/meta';

export interface SearchDoc {
  id: string;
  kind: 'Chapter' | 'Section' | 'Formula' | 'Calculator' | 'Troubleshooting' | 'Glossary' | 'Simulator';
  title: string;
  context: string;
  path: string;
  text: string;
}

let index: SearchDoc[] | null = null;

export function buildIndex(): SearchDoc[] {
  if (index) return index;
  const docs: SearchDoc[] = [];
  for (const c of chapters) {
    docs.push({ id: c.id, kind: 'Chapter', title: `${c.module}. ${c.title}`, context: c.domain, path: `/learn/${c.id}`, text: `${c.title} ${c.description} ${plain(c.summary)}`.toLowerCase() });
    for (const s of c.sections) docs.push({ id: `${c.id}#${s.id}`, kind: 'Section', title: s.title, context: `Module ${c.module} · ${c.title}`, path: `/learn/${c.id}?s=${s.id}`, text: `${s.title} ${plain(s.body)}`.toLowerCase() });
    for (const g of c.glossary) docs.push({ id: `${c.id}:g:${g.term}`, kind: 'Glossary', title: g.term, context: g.definition.slice(0, 120), path: `/glossary?q=${encodeURIComponent(g.term)}`, text: `${g.term} ${g.definition}`.toLowerCase() });
  }
  for (const f of formulas) docs.push({ id: f.id, kind: 'Formula', title: f.name, context: f.category, path: `/formulas?f=${f.id}`, text: `${f.name} ${f.category} ${f.useCase} ${f.variables.map((v) => v.meaning).join(' ')}`.toLowerCase() });
  for (const c of calculators) docs.push({ id: c.id, kind: 'Calculator', title: `${c.number}. ${c.title}`, context: c.category, path: `/calculators/${c.id}`, text: `${c.title} ${c.description} ${c.category}`.toLowerCase() });
  for (const t of troubleshooting) docs.push({ id: t.id, kind: 'Troubleshooting', title: t.title, context: t.layer, path: `/troubleshooting?t=${t.id}`, text: `${t.title} ${t.symptoms.join(' ')} ${t.tags.join(' ')} ${t.likelyCauses.join(' ')}`.toLowerCase() });
  for (const s of SIMULATORS) docs.push({ id: s.id, kind: 'Simulator', title: s.title, context: 'Simulator', path: `/simulators/${s.id}`, text: `${s.title} ${s.description}`.toLowerCase() });
  index = docs;
  return docs;
}

const KIND_WEIGHT: Record<SearchDoc['kind'], number> = { Chapter: 3, Calculator: 2.5, Simulator: 2.5, Formula: 2, Troubleshooting: 2, Section: 1.5, Glossary: 1.2 };

export function search(query: string, limit = 40): SearchDoc[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const scored: { d: SearchDoc; s: number }[] = [];
  for (const d of buildIndex()) {
    const title = d.title.toLowerCase();
    let score = 0;
    let all = true;
    for (const t of terms) {
      const inTitle = title.includes(t);
      const inText = d.text.includes(t);
      if (!inTitle && !inText) {
        all = false;
        break;
      }
      score += inTitle ? 5 : 1;
      if (title.startsWith(t)) score += 2;
    }
    if (!all) continue;
    if (title === q) score += 10;
    scored.push({ d, s: score * KIND_WEIGHT[d.kind] });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.d);
}
