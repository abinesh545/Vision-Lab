import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { troubleshooting } from '../content/troubleshooting';
import type { TroubleshootingEntry } from '../content/types';
import { chapterById } from '../content';
import { PageHeader } from '../components/ui';

const LAYERS = ['Physical/Optical', 'Electrical/Link', 'Protocol/Transport', 'Driver/OS', 'SDK/Application', 'Algorithm/Calibration', 'Mechanical/Synchronization'] as const;

function List({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <Tag className={`${ordered ? 'list-decimal' : 'list-disc'} space-y-0.5 pl-5 text-sm`}>{items.map((i) => <li key={i}>{i}</li>)}</Tag>
    </div>
  );
}

function Entry({ t, open }: { t: TroubleshootingEntry; open: boolean }) {
  return (
    <details id={`t-${t.id}`} open={open} className="card scroll-mt-20 p-4">
      <summary className="cursor-pointer">
        <span className="font-semibold">{t.title}</span>
        <span className="chip ml-2 border-indigo-300 text-indigo-700 dark:border-indigo-800 dark:text-indigo-300">{t.layer}</span>
      </summary>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <List title="Symptoms" items={t.symptoms} />
        <List title="Likely causes" items={t.likelyCauses} />
        <List title="Diagnostic steps" items={t.diagnosticSteps} ordered />
        <List title="Data to collect" items={t.dataToCollect} />
        <List title="Expected observations" items={t.expectedObservations} />
        <List title="Potential solutions" items={t.solutions} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {t.relatedChapters.map((c) => {
          const ch = chapterById.get(c);
          return ch ? <Link key={c} to={`/learn/${c}`} className="chip border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300">{ch.module}. {ch.title}</Link> : null;
        })}
        {t.tags.map((g) => <span key={g} className="chip border-slate-300 text-slate-500 dark:border-slate-700">#{g}</span>)}
      </div>
    </details>
  );
}

export default function Troubleshooting() {
  const [params] = useSearchParams();
  const focus = params.get('t');
  const [q, setQ] = useState('');
  const [layer, setLayer] = useState('All');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return troubleshooting.filter((t) => (layer === 'All' || t.layer === layer) && (!s || JSON.stringify(t).toLowerCase().includes(s)));
  }, [q, layer]);
  useEffect(() => {
    if (focus) setTimeout(() => document.getElementById(`t-${focus}`)?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, [focus]);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Engineering troubleshooting guide" subtitle="Diagnostic workflows organised by system layer. Work bottom-up: physical → electrical → protocol → driver → SDK → algorithm; verify each layer before blaming the next." />
      <div className="card mb-6 p-4 text-sm">
        <h2 className="mb-2 font-semibold">Layered debugging model</h2>
        <ol className="grid gap-1 sm:grid-cols-2">
          {LAYERS.map((l, i) => (
            <li key={l}><button className="text-left text-sky-700 hover:underline dark:text-sky-400" onClick={() => setLayer(l)}>{i + 1}. {l}</button> <span className="text-slate-500">({troubleshooting.filter((t) => t.layer === l).length})</span></li>
          ))}
        </ol>
      </div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <input className="input max-w-sm" placeholder="Search symptoms, causes, tools…" aria-label="Search troubleshooting" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-xs" aria-label="Layer" value={layer} onChange={(e) => setLayer(e.target.value)}>
          <option>All</option>
          {LAYERS.map((l) => <option key={l}>{l}</option>)}
        </select>
      </div>
      <div className="space-y-3">
        {list.map((t) => <Entry key={t.id} t={t} open={focus === t.id} />)}
        {list.length === 0 && <p className="text-sm text-slate-500">No matching workflows.</p>}
      </div>
    </div>
  );
}
