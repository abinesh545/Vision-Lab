import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, Trash2, Upload } from 'lucide-react';
import { chapterById, chapters } from '../content';
import type { QuizQuestion } from '../content/types';
import { Markdown } from '../components/Markdown';
import { Quiz } from '../components/Quiz';
import { Card, PageHeader } from '../components/ui';
import { actions, exportJSON, hasPersistError, parseBackup, useData } from '../store/store';

/* ------------------------------- Glossary ------------------------------ */

export function Glossary() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const all = useMemo(() => {
    const m = new Map<string, { term: string; definition: string; chapters: string[] }>();
    for (const c of chapters)
      for (const g of c.glossary) {
        const k = g.term.toLowerCase();
        const e = m.get(k);
        if (e) {
          if (!e.chapters.includes(c.id)) e.chapters.push(c.id);
        } else m.set(k, { term: g.term, definition: g.definition, chapters: [c.id] });
      }
    return [...m.values()].sort((a, b) => a.term.localeCompare(b.term));
  }, []);
  const s = q.trim().toLowerCase();
  const list = all.filter((g) => !s || g.term.toLowerCase().includes(s) || g.definition.toLowerCase().includes(s));
  const letters = [...new Set(list.map((g) => g.term[0].toUpperCase()))];
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Engineering glossary" subtitle={`${all.length} terms collected from all modules.`} />
      <input className="input no-print mb-4 max-w-md" placeholder="Filter terms…" aria-label="Filter glossary" value={q} onChange={(e) => setQ(e.target.value)} />
      {letters.map((L) => (
        <section key={L} className="mb-6">
          <h2 className="mb-2 border-b border-slate-200 text-lg font-semibold dark:border-slate-800">{L}</h2>
          <dl className="space-y-2">
            {list
              .filter((g) => g.term[0].toUpperCase() === L)
              .map((g) => (
                <div key={g.term}>
                  <dt className="font-medium">{g.term}</dt>
                  <dd className="text-sm text-slate-600 dark:text-slate-400">
                    {g.definition}{' '}
                    {g.chapters.map((c) => (
                      <Link key={c} to={`/learn/${c}`} className="ml-1 text-xs text-sky-700 hover:underline dark:text-sky-400">
                        [M{chapterById.get(c)?.module}]
                      </Link>
                    ))}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------ Flashcards ----------------------------- */

interface Card_ {
  key: string;
  front: string;
  back: string;
  chapter: string;
}

const allCards: Card_[] = chapters.flatMap((c) => c.flashcards.map((f, i) => ({ key: `${c.id}:${i}`, front: f.front, back: f.back, chapter: c.id })));

export function Flashcards() {
  const [params, setParams] = useSearchParams();
  const chapter = params.get('c') ?? 'all';
  const [mode, setMode] = useState<'due' | 'all'>('due');
  const state = useData((d) => d.flashcards);
  const [now] = useState(() => Date.now());
  const deck = useMemo(() => {
    const base = allCards.filter((c) => chapter === 'all' || c.chapter === chapter);
    return mode === 'due' ? base.filter((c) => (state[c.key]?.due ?? 0) <= now) : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter, mode]);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [session, setSession] = useState({ seen: 0, correct: 0 });
  const card = deck[i];
  const boxes = [0, 1, 2, 3, 4].map((b) => allCards.filter((c) => (chapter === 'all' || c.chapter === chapter) && (state[c.key]?.box ?? 0) === b).length);

  const answer = (ok: boolean) => {
    if (!card) return;
    actions.reviewCard(card.key, ok);
    const s = { seen: session.seen + 1, correct: session.correct + (ok ? 1 : 0) };
    setSession(s);
    setFlipped(false);
    if (i + 1 >= deck.length) actions.recordRevision(s.seen, s.correct);
    setI(i + 1);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Flashcards" subtitle="Leitner spaced repetition: correct answers move a card to a box with a longer interval (0, 1, 3, 7, 21 days); a wrong answer sends it back to box 0." />
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <select className="input max-w-xs" aria-label="Chapter" value={chapter} onChange={(e) => { setParams(e.target.value === 'all' ? {} : { c: e.target.value }); setI(0); setFlipped(false); }}>
          <option value="all">All chapters ({allCards.length})</option>
          {chapters.map((c) => <option key={c.id} value={c.id}>{c.module}. {c.title} ({c.flashcards.length})</option>)}
        </select>
        <select className="input max-w-[12rem]" aria-label="Mode" value={mode} onChange={(e) => { setMode(e.target.value as 'due' | 'all'); setI(0); }}>
          <option value="due">Due cards</option>
          <option value="all">All cards</option>
        </select>
      </div>
      <div className="mb-4 grid grid-cols-5 gap-2 text-center text-xs">
        {boxes.map((n, b) => (
          <div key={b} className="rounded border border-slate-200 py-1 dark:border-slate-800">
            <div className="text-slate-500">Box {b}</div>
            <div className="font-semibold">{n}</div>
          </div>
        ))}
      </div>
      {card ? (
        <div>
          <div className="mb-2 text-sm text-slate-500">
            Card {i + 1} of {deck.length} · <Link className="text-sky-700 underline dark:text-sky-400" to={`/learn/${card.chapter}`}>Module {chapterById.get(card.chapter)?.module}</Link>
          </div>
          <button className="card flex min-h-[14rem] w-full items-center justify-center p-6 text-center text-lg hover:border-sky-400" onClick={() => setFlipped((f) => !f)} aria-label={flipped ? "Flip card to question" : "Flip card to answer"} data-testid="flashcard">
            <Markdown className="prose max-w-none dark:prose-invert">{flipped ? card.back : card.front}</Markdown>
          </button>
          <div className="mt-3 flex justify-center gap-2">
            {!flipped ? (
              <button className="btn-primary" onClick={() => setFlipped(true)}>Show answer</button>
            ) : (
              <>
                <button className="btn border-red-400 text-red-700 dark:text-red-400" onClick={() => answer(false)}>Didn't know</button>
                <button className="btn border-emerald-500 text-emerald-700 dark:text-emerald-400" onClick={() => answer(true)}>Knew it</button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="card p-6 text-center">
          <p className="font-medium">{deck.length === 0 ? 'No cards due. 🎉' : 'Session complete.'}</p>
          {session.seen > 0 && <p className="mt-1 text-sm text-slate-500">{session.correct}/{session.seen} correct this session.</p>}
          <button className="btn mt-3" onClick={() => { setMode('all'); setI(0); setSession({ seen: 0, correct: 0 }); }}>Review all cards</button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Revision ------------------------------ */

export function Revision() {
  const results = useData((d) => d.quizResults);
  const sessions = useData((d) => d.revisionSessions);
  const [mix, setMix] = useState<{ qs: QuizQuestion[]; key: number } | null>(null);
  const [level, setLevel] = useState<'all' | 'Foundational' | 'Intermediate' | 'Advanced'>('all');
  const startMixed = () => {
    const pool = chapters.filter((c) => level === 'all' || c.difficulty === level).flatMap((c) => c.quiz);
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 15);
    setMix({ qs: picked, key: Date.now() });
  };
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Revision & quizzes" subtitle="Mixed revision sessions across modules, per-chapter quiz history, and difficulty filtering." />
      <Card title="Mixed revision session" className="mb-6">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="lvl">Difficulty</label>
            <select id="lvl" className="input" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
              <option value="all">All levels</option>
              <option>Foundational</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
          <button className="btn-primary" onClick={startMixed}>Start 15-question session</button>
          <Link className="btn" to="/flashcards">Flashcards</Link>
        </div>
        {mix && <div className="mt-4"><Quiz key={mix.key} questions={mix.qs} storageKey="mixed" title="Mixed revision" /></div>}
      </Card>
      <Card title="Per-chapter quiz results">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-[11px] uppercase text-slate-500">
              <th className="py-1">Module</th>
              <th>Difficulty</th>
              <th>Attempts</th>
              <th>Best</th>
              <th>Last</th>
            </tr>
          </thead>
          <tbody>
            {chapters.map((c) => {
              const r = results[c.id] ?? [];
              const best = r.reduce((m, x) => Math.max(m, x.score / x.total), 0);
              const last = r[r.length - 1];
              return (
                <tr key={c.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-1"><Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${c.id}?s=quiz`}>{c.module}. {c.title}</Link></td>
                  <td className="text-xs">{c.difficulty}</td>
                  <td>{r.length}</td>
                  <td>{r.length ? `${Math.round(best * 100)} %` : '—'}</td>
                  <td>{last ? `${last.score}/${last.total}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {results.mixed && <p className="mt-3 text-sm text-slate-500">Mixed sessions: {results.mixed.length}, last {results.mixed[results.mixed.length - 1].score}/{results.mixed[results.mixed.length - 1].total}</p>}
        {sessions.length > 0 && <p className="mt-1 text-sm text-slate-500">Flashcard sessions: {sessions.length}</p>}
      </Card>
    </div>
  );
}

/* --------------------------- Bookmarks & notes -------------------------- */

export function NotesPage() {
  const bookmarks = useData((d) => d.bookmarks);
  const notes = useData((d) => d.notes);
  const [general, setGeneral] = useState(notes.general?.text ?? '');
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Bookmarks & notes" subtitle="Everything is stored locally in this browser. Use Backup to export." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={`Bookmarks (${bookmarks.length})`}>
          {bookmarks.length === 0 ? (
            <p className="text-sm text-slate-500">Use the bookmark buttons on chapters, sections and formulas.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {bookmarks.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    <span className="chip mr-2 border-slate-300 text-slate-500 dark:border-slate-700">{b.kind}</span>
                    <Link className="text-sky-700 hover:underline dark:text-sky-400" to={b.path}>{b.title}</Link>
                  </span>
                  <button aria-label={`Remove bookmark ${b.title}`} className="text-slate-400 hover:text-red-600" onClick={() => actions.toggleBookmark(b)}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="General notebook">
          <textarea className="input h-48 font-sans" aria-label="General notes" value={general} onChange={(e) => setGeneral(e.target.value)} onBlur={() => actions.setNote('general', general)} placeholder="Free-form notes (saved when you leave the field)." />
        </Card>
      </div>
      <Card title="Chapter notes" className="mt-6">
        {Object.entries(notes).filter(([k]) => k !== 'general').length === 0 ? (
          <p className="text-sm text-slate-500">No chapter notes yet. Use the notes panel on any chapter.</p>
        ) : (
          <div className="space-y-4">
            {Object.entries(notes)
              .filter(([k]) => k !== 'general')
              .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
              .map(([k, n]) => {
                const c = chapterById.get(k);
                return (
                  <div key={k} className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    <Link className="font-medium text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${k}`}>{c ? `${c.module}. ${c.title}` : k}</Link>
                    <span className="ml-2 text-xs text-slate-400">{new Date(n.updatedAt).toLocaleString()}</span>
                    <Markdown className="prose prose-sm mt-1 max-w-none dark:prose-invert">{n.text}</Markdown>
                  </div>
                );
              })}
          </div>
        )}
      </Card>
    </div>
  );
}

/* --------------------------- Calculation history ------------------------ */

export function HistoryPage() {
  const hist = useData((d) => d.calcHistory);
  const saved = useData((d) => d.savedConfigs);
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Calculation history" subtitle="Results you logged from calculators, and saved calculator configurations." actions={hist.length > 0 && <button className="btn" onClick={() => confirm('Clear calculation history?') && actions.clearHistory()}><Trash2 size={14} /> Clear history</button>} />
      <Card title={`Saved configurations (${saved.length})`} className="mb-6">
        {saved.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (
          <ul className="space-y-1 text-sm">
            {saved.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <button className="truncate text-left text-sky-700 hover:underline dark:text-sky-400" onClick={() => nav(`/calculators/${s.calcId}?config=${s.id}`)}>{s.name}</button>
                <span className="text-xs text-slate-400">{s.calcId}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={`Logged results (${hist.length})`}>
        {hist.length === 0 ? <p className="text-sm text-slate-500">Press “Log” on any calculator result to record it here.</p> : (
          <table className="w-full text-left text-sm">
            <thead><tr className="text-[11px] uppercase text-slate-500"><th className="py-1">When</th><th>Calculator</th><th>Result</th></tr></thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="whitespace-nowrap py-1 pr-2 text-xs text-slate-500">{new Date(h.at).toLocaleString()}</td>
                  <td className="pr-2"><Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/calculators/${h.calcId}`}>{h.title}</Link></td>
                  <td className="mono text-xs">{h.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------ Settings/backup ------------------------- */

export function SettingsPage() {
  const data = useData((d) => d);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const doExport = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `visionlab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const counts = {
    'Completed chapters': Object.keys(data.completed).length,
    Bookmarks: data.bookmarks.length,
    Notes: Object.keys(data.notes).length,
    'Quiz attempts': Object.values(data.quizResults).reduce((a, r) => a + r.length, 0),
    'Flashcards reviewed': Object.keys(data.flashcards).length,
    'Exercises done': Object.keys(data.exercisesDone).length,
    'Calculation history': data.calcHistory.length,
    'Saved configurations': data.savedConfigs.length,
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Backup & settings" subtitle="VisionLab stores your learning data only in this browser (localStorage). Export a backup regularly — clearing browser data or switching browsers will otherwise lose it." />
      {hasPersistError() && <div role="alert" className="mb-4 rounded border border-red-400 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">The browser refused to save data (storage full or disabled). Export a backup now.</div>}
      <Card title="Your data" className="mb-6">
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {Object.entries(counts).map(([k, v]) => (
            <div key={k} className="rounded border border-slate-200 p-2 dark:border-slate-800"><dt className="text-[11px] text-slate-500">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>
          ))}
        </dl>
      </Card>
      <Card title="Export / import" className="mb-6">
        <div className="flex flex-wrap items-end gap-2">
          <button className="btn-primary" onClick={doExport}><Download size={15} /> Export backup (JSON)</button>
          <div>
            <label className="label" htmlFor="imode">Import mode</label>
            <select id="imode" className="input" value={mode} onChange={(e) => setMode(e.target.value as 'merge' | 'replace')}>
              <option value="merge">Merge with current data</option>
              <option value="replace">Replace current data</option>
            </select>
          </div>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import backup…</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="import-input"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                actions.importData(parseBackup(await f.text()), mode);
                setMsg(`Imported ${f.name} (${mode}).`);
              } catch (err) {
                setMsg(`Import failed: ${(err as Error).message}`);
              }
              e.target.value = '';
            }}
          />
        </div>
        {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
      </Card>
      <Card title="Danger zone">
        <button className="btn border-red-400 text-red-700 dark:text-red-400" onClick={() => confirm('Delete all local VisionLab data? Export a backup first.') && actions.reset()}>
          <Trash2 size={15} /> Reset all learning data
        </button>
      </Card>
      <p className="mt-6 text-xs text-slate-500">Offline: once loaded, VisionLab caches itself (PWA service worker) and works without a network connection. Install it from your browser's address bar for an app-like window.</p>
    </div>
  );
}
