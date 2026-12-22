import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { formulas } from '../content/formulas';
import { calculatorById } from '../calc/registry';
import { chapterById } from '../content';
import { Markdown, Tex } from '../components/Markdown';
import { PageHeader } from '../components/ui';
import { actions, useData } from '../store/store';

const CATS = [...new Set(formulas.map((f) => f.category))];

export default function Formulas() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('All');
  const focus = params.get('f');
  const bookmarks = useData((d) => d.bookmarks);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return formulas.filter((f) => (cat === 'All' || f.category === cat) && (!t || `${f.name} ${f.category} ${f.useCase} ${f.variables.map((v) => v.meaning).join(' ')}`.toLowerCase().includes(t)));
  }, [q, cat]);
  useEffect(() => {
    if (focus) setTimeout(() => document.getElementById(`f-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [focus]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Engineering formula library" subtitle={`${formulas.length} formulas across ${CATS.length} categories, each with variables, units, assumptions, a worked example, use case, common mistakes and a link to the matching calculator.`} />
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <input className="input max-w-sm" placeholder="Filter formulas…" aria-label="Filter formulas" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-xs" aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option>All</option>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        {focus && <button className="btn" onClick={() => setParams({})}>Clear highlight</button>}
      </div>
      <p className="mb-3 text-sm text-slate-500">{list.length} shown</p>
      <div className="space-y-4">
        {list.map((f) => {
          const calc = f.calculator ? calculatorById.get(f.calculator) : undefined;
          const ch = f.chapter ? chapterById.get(f.chapter) : undefined;
          const bm = bookmarks.some((b) => b.id === `formula:${f.id}`);
          return (
            <article key={f.id} id={`f-${f.id}`} className={`card scroll-mt-20 p-4 ${focus === f.id ? 'ring-2 ring-sky-500' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{f.category}</div>
                  <h2 className="text-lg font-semibold">{f.name}</h2>
                </div>
                <div className="no-print flex gap-2">
                  {calc && <Link className="btn px-2 py-1 text-xs" to={`/calculators/${calc.id}`}>Open calculator</Link>}
                  <button className="btn px-2 py-1 text-xs" aria-pressed={bm} aria-label={`Bookmark ${f.name}`} onClick={() => actions.toggleBookmark({ id: `formula:${f.id}`, kind: 'formula', path: `/formulas?f=${f.id}`, title: f.name })}>
                    {bm ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
                  </button>
                </div>
              </div>
              <div className="my-3 rounded bg-slate-50 py-2 text-lg dark:bg-slate-800/60"><Tex block>{f.tex}</Tex></div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Variables</h3>
                  <table className="w-full text-sm">
                    <tbody>
                      {f.variables.map((v) => (
                        <tr key={v.symbol} className="border-t border-slate-100 dark:border-slate-800">
                          <td className="py-1 pr-2 align-top"><Tex>{v.symbol}</Tex></td>
                          <td className="py-1 pr-2">{v.meaning}</td>
                          <td className="mono py-1 text-xs text-slate-500">{v.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <h3 className="mb-1 mt-3 text-xs font-semibold uppercase text-slate-500">Assumptions</h3>
                  <ul className="list-disc pl-5 text-sm">{f.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">Worked example</h3>
                  <Markdown className="prose prose-sm max-w-none dark:prose-invert">{f.workedExample}</Markdown>
                  <h3 className="mb-1 mt-3 text-xs font-semibold uppercase text-slate-500">Practical use</h3>
                  <p className="text-sm">{f.useCase}</p>
                  <h3 className="mb-1 mt-3 text-xs font-semibold uppercase text-slate-500">Common mistakes</h3>
                  <ul className="list-disc pl-5 text-sm text-rose-800 dark:text-rose-300">{f.commonMistakes.map((a) => <li key={a}>{a}</li>)}</ul>
                  {ch && <p className="mt-3 text-sm">Theory: <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${ch.id}`}>Module {ch.module} — {ch.title}</Link></p>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
