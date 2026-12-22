import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ClipboardCopy, Download, History, RotateCcw, Save, Trash2 } from 'lucide-react';
import { calculatorById, calculators, defaultValues } from '../calc/registry';
import type { CalcDefinition, CalcResult, Values } from '../calc/types';
import { Tex } from '../components/Markdown';
import { Breadcrumbs } from '../components/Layout';
import { Card, KindBadge, PageHeader } from '../components/ui';
import { chapterById } from '../content';
import { formulas } from '../content/formulas';
import { actions, useData } from '../store/store';
import NotFound from './NotFound';

export function CalculatorsIndex() {
  const groups = useMemo(() => {
    const m = new Map<string, CalcDefinition[]>();
    for (const c of calculators) m.set(c.category, [...(m.get(c.category) ?? []), c]);
    return [...m.entries()];
  }, []);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Engineering calculator laboratory" subtitle="30 calculators with formulas, intermediate steps, assumptions, presets, reverse modes and export. Every function is unit-tested; theoretical, practical, estimated and assumed values are labelled." />
      {groups.map(([cat, list]) => (
        <section key={cat} className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{cat}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c) => (
              <Link key={c.id} to={`/calculators/${c.id}`} className="card block p-4 transition hover:border-sky-400 hover:shadow-sm">
                <div className="mb-1 text-xs text-slate-400">#{c.number}</div>
                <div className="font-medium">{c.title}</div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{c.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function resultToText(def: CalcDefinition, values: Values, r: CalcResult): string {
  const lines = [`VisionLab — ${def.title}`, `Date: ${new Date().toISOString()}`, '', 'Inputs:'];
  for (const i of def.inputs) if (!i.visibleWhen || i.visibleWhen(values)) lines.push(`  ${i.label}: ${values[i.key]}${i.unit ? ' ' + i.unit : ''}`);
  lines.push('', 'Results:');
  for (const o of r.outputs) lines.push(`  ${o.label}: ${o.value} [${o.kind}]`);
  if (r.steps.length) {
    lines.push('', 'Steps:');
    for (const s of r.steps) lines.push(`  ${s.label}: ${s.tex ?? s.text ?? ''}`);
  }
  if (r.warnings.length) lines.push('', 'Warnings:', ...r.warnings.map((w) => '  ! ' + w));
  lines.push('', 'Assumptions:', ...def.assumptions.map((a) => '  - ' + a));
  return lines.join('\n');
}

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CalculatorPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const def = calculatorById.get(id);
  const [values, setValues] = useState<Values>(() => (def ? defaultValues(def) : {}));
  const [copied, setCopied] = useState(false);
  const allSaved = useData((d) => d.savedConfigs);
  const saved = useMemo(() => allSaved.filter((c) => c.calcId === id), [allSaved, id]);

  useEffect(() => {
    if (!def) return;
    const cfg = params.get('config');
    const p = params.get('preset');
    const savedCfg = cfg ? saved.find((s) => s.id === cfg) : undefined;
    if (savedCfg) setValues({ ...defaultValues(def), ...savedCfg.values });
    else if (p && def.presets[Number(p)]) setValues({ ...defaultValues(def), ...def.presets[Number(p)].values });
    else setValues(defaultValues(def));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, params]);

  const { result, error } = useMemo(() => {
    if (!def) return { result: null, error: null };
    try {
      return { result: def.compute(values), error: null };
    } catch (e) {
      return { result: null, error: (e as Error).message };
    }
  }, [def, values]);

  if (!def) return <NotFound />;
  const relatedFormulas = formulas.filter((f) => f.calculator === def.id);
  const chapter = chapterById.get(def.chapter);

  return (
    <div className="mx-auto max-w-7xl">
      <Breadcrumbs items={[{ label: 'Calculators', to: '/calculators' }, { label: def.title }]} />
      <PageHeader
        title={`${def.number}. ${def.title}`}
        subtitle={
          <>
            {def.description}
            {chapter && (
              <>
                {' '}
                Theory:{' '}
                <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${chapter.id}`}>
                  Module {chapter.module} — {chapter.title}
                </Link>
                .
              </>
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <div className="space-y-4">
          <Card title="Inputs" actions={<button className="btn px-2 py-1 text-xs" onClick={() => setValues(defaultValues(def))}><RotateCcw size={13} /> Reset</button>}>
            <form className="space-y-3" onSubmit={(e) => e.preventDefault()} aria-label={`${def.title} inputs`}>
              {def.inputs
                .filter((i) => !i.visibleWhen || i.visibleWhen(values))
                .map((i) => {
                  const fid = `in-${i.key}`;
                  if (i.type === 'select')
                    return (
                      <div key={i.key}>
                        <label htmlFor={fid} className="label">{i.label}</label>
                        <select id={fid} className="input" value={String(values[i.key])} onChange={(e) => setValues((v) => ({ ...v, [i.key]: e.target.value }))}>
                          {i.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </div>
                    );
                  if (i.type === 'boolean')
                    return (
                      <label key={i.key} className="flex items-center gap-2 text-sm">
                        <input id={fid} type="checkbox" className="h-4 w-4 accent-sky-600" checked={values[i.key] === true} onChange={(e) => setValues((v) => ({ ...v, [i.key]: e.target.checked }))} />
                        {i.label}
                      </label>
                    );
                  return (
                    <div key={i.key}>
                      <label htmlFor={fid} className="label">
                        {i.label} {i.unit && <span className="text-slate-400">[{i.unit}]</span>}
                      </label>
                      <input id={fid} type="number" step="any" className="input" min={i.min} max={i.max} value={values[i.key] === '' ? '' : String(values[i.key])} onChange={(e) => setValues((v) => ({ ...v, [i.key]: e.target.value === '' ? '' : Number(e.target.value) }))} />
                      {i.help && <p className="mt-0.5 text-[11px] text-slate-500">{i.help}</p>}
                    </div>
                  );
                })}
            </form>
          </Card>
          <Card title="Presets — practical examples">
            <div className="flex flex-wrap gap-2">
              {def.presets.map((p) => (
                <button key={p.name} className="btn px-2 py-1 text-xs" onClick={() => setValues({ ...defaultValues(def), ...p.values })}>
                  {p.name}
                </button>
              ))}
            </div>
          </Card>
          <Card title="Saved configurations">
            <div className="mb-2 flex gap-2">
              <button
                className="btn px-2 py-1 text-xs"
                onClick={() => {
                  const name = prompt('Name for this configuration:', `${def.title} ${new Date().toLocaleString()}`);
                  if (name) actions.saveConfig(def.id, name, values);
                }}
              >
                <Save size={13} /> Save current
              </button>
            </div>
            {saved.length === 0 ? (
              <p className="text-xs text-slate-500">No saved configurations.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {saved.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <button className="truncate text-left text-sky-700 hover:underline dark:text-sky-400" onClick={() => setValues({ ...defaultValues(def), ...s.values })}>
                      {s.name}
                    </button>
                    <button aria-label={`Delete ${s.name}`} className="text-slate-400 hover:text-red-600" onClick={() => actions.deleteConfig(s.id)}>
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card
            title="Results"
            actions={
              result && (
                <div className="flex flex-wrap gap-1">
                  <button
                    className="btn px-2 py-1 text-xs"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(resultToText(def, values, result));
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      } catch {
                        /* clipboard unavailable */
                      }
                    }}
                  >
                    <ClipboardCopy size={13} /> {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button className="btn px-2 py-1 text-xs" onClick={() => download(`${def.id}.txt`, resultToText(def, values, result), 'text/plain')}>
                    <Download size={13} /> TXT
                  </button>
                  <button className="btn px-2 py-1 text-xs" onClick={() => download(`${def.id}.json`, JSON.stringify({ calculator: def.id, title: def.title, at: new Date().toISOString(), inputs: values, outputs: result.outputs, steps: result.steps, warnings: result.warnings, assumptions: def.assumptions, table: result.table }, null, 2), 'application/json')}>
                    <Download size={13} /> JSON
                  </button>
                  {result.table && (
                    <button className="btn px-2 py-1 text-xs" onClick={() => download(`${def.id}.csv`, [result.table!.headers, ...result.table!.rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv')}>
                      <Download size={13} /> CSV
                    </button>
                  )}
                  <button className="btn px-2 py-1 text-xs" onClick={() => actions.addHistory({ calcId: def.id, title: def.title, values, summary: result.outputs.filter((o) => o.emphasis).map((o) => `${o.label}: ${o.value}`).join(' · ') || `${result.outputs[0].label}: ${result.outputs[0].value}` })}>
                    <History size={13} /> Log
                  </button>
                </div>
              )
            }
          >
            {error ? (
              <div role="alert" className="flex items-start gap-2 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
              </div>
            ) : (
              result && (
                <div className="space-y-4" data-testid="calc-results">
                  <dl className="grid gap-2 sm:grid-cols-2">
                    {result.outputs.map((o) => (
                      <div key={o.label} className={`rounded-md border px-3 py-2 ${o.emphasis ? 'border-sky-400 bg-sky-50 dark:border-sky-700 dark:bg-sky-950/30' : 'border-slate-200 dark:border-slate-800'}`}>
                        <dt className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          {o.label} <KindBadge kind={o.kind} />
                        </dt>
                        <dd className="mono mt-0.5 break-words text-sm font-semibold">{o.value}</dd>
                      </div>
                    ))}
                  </dl>
                  {result.warnings.length > 0 && (
                    <ul className="space-y-1">
                      {result.warnings.map((w) => (
                        <li key={w} className="flex items-start gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {w}
                        </li>
                      ))}
                    </ul>
                  )}
                  {result.steps.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Intermediate steps</h3>
                      <ol className="space-y-1.5">
                        {result.steps.map((s, i) => (
                          <li key={i} className="flex flex-wrap items-baseline gap-x-3 text-sm">
                            <span className="w-44 shrink-0 text-slate-500">{i + 1}. {s.label}</span>
                            <span tabIndex={0} className="min-w-0 overflow-x-auto">{s.tex ? <Tex>{s.tex}</Tex> : s.text}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                  {result.table && (
                    <div tabIndex={0} className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800">
                            {result.table.headers.map((h) => (
                              <th key={h} className="px-2 py-1 font-medium text-slate-600 dark:text-slate-400">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {result.table.rows.map((r, i) => (
                            <tr key={i} className="border-b border-slate-100 dark:border-slate-800/60">
                              {r.map((c, j) => (
                                <td key={j} className="mono px-2 py-1 text-xs">{c}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )
            )}
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Formula">
              <div className="space-y-2">
                {def.formulas.map((f) => (
                  <Tex key={f} block>{f}</Tex>
                ))}
              </div>
              <table className="mt-3 w-full text-left text-sm">
                <thead>
                  <tr className="text-[11px] uppercase text-slate-500">
                    <th className="py-1">Symbol</th>
                    <th>Meaning</th>
                    <th>Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {def.variables.map((v) => (
                    <tr key={v.symbol} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="mono py-1 pr-2">{v.symbol}</td>
                      <td className="pr-2">{v.meaning}</td>
                      <td className="mono">{v.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title="Assumptions & limits">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {def.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <div className="mt-3 rounded border-l-4 border-amber-500 bg-amber-50 p-2 text-sm dark:bg-amber-950/30">
                <span className="font-medium">Theory vs practice: </span>
                {def.theoryVsPractice}
              </div>
              {def.reverse && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400"><span className="font-medium">Reverse calculation: </span>{def.reverse}</p>}
              {relatedFormulas.length > 0 && (
                <p className="mt-2 text-sm">
                  Formula library:{' '}
                  {relatedFormulas.map((f, i) => (
                    <span key={f.id}>
                      {i > 0 && ', '}
                      <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/formulas?f=${f.id}`}>{f.name}</Link>
                    </span>
                  ))}
                </p>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
