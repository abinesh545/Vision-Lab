import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, BookmarkCheck, CheckCircle2, Circle, Clock, ExternalLink, Printer } from 'lucide-react';
import { chapterById, chapters } from '../content';
import { calculatorById } from '../calc/registry';
import { SIMULATORS } from '../sim/meta';
import { Markdown, Tex } from '../components/Markdown';
import { Quiz } from '../components/Quiz';
import { Breadcrumbs } from '../components/Layout';
import { actions, useData } from '../store/store';
import NotFound from './NotFound';

function NotesBox({ noteKey }: { noteKey: string }) {
  const saved = useData((d) => d.notes[noteKey]);
  const [text, setText] = useState(saved?.text ?? '');
  const [status, setStatus] = useState<'saved' | 'dirty'>('saved');
  useEffect(() => {
    setText(saved?.text ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteKey]);
  useEffect(() => {
    if (status !== 'dirty') return;
    const t = setTimeout(() => {
      actions.setNote(noteKey, text);
      setStatus('saved');
    }, 600);
    return () => clearTimeout(t);
  }, [text, status, noteKey]);
  return (
    <div>
      <label htmlFor={`note-${noteKey}`} className="label flex justify-between">
        <span>Personal notes</span>
        <span className="text-[10px] text-slate-400">{status === 'saved' ? (saved ? `saved ${new Date(saved.updatedAt).toLocaleDateString()}` : 'stored locally') : 'saving…'}</span>
      </label>
      <textarea
        id={`note-${noteKey}`}
        className="input h-40 resize-y font-sans"
        placeholder="Markdown supported. Stored in this browser — export from Backup."
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setStatus('dirty');
        }}
      />
    </div>
  );
}

export default function ChapterPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const ch = chapterById.get(id);
  const completed = useData((d) => (ch ? d.completed[ch.id] : undefined));
  const bookmarks = useData((d) => d.bookmarks);
  const exercisesDone = useData((d) => d.exercisesDone);

  useEffect(() => {
    if (ch) actions.visit(ch.id);
  }, [ch]);
  useEffect(() => {
    const s = params.get('s');
    if (s) setTimeout(() => document.getElementById(s)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [params, id]);

  if (!ch) return <NotFound />;
  const idx = chapters.findIndex((c) => c.id === ch.id);
  const prev = chapters[idx - 1];
  const next = chapters[idx + 1];
  const isBm = (bid: string) => bookmarks.some((b) => b.id === bid);

  const toc = [
    { id: 'summary', title: 'Summary' },
    ...ch.sections.map((s) => ({ id: s.id, title: s.title })),
    { id: 'worked-examples', title: 'Worked examples' },
    { id: 'revision', title: 'Revision questions' },
    { id: 'exercises', title: 'Practical exercises' },
    { id: 'quiz', title: 'Quiz' },
    { id: 'references', title: 'References' },
  ];

  return (
    <div className="mx-auto flex max-w-[1400px] gap-8">
      <article className="min-w-0 flex-1">
        <Breadcrumbs items={[{ label: ch.domain }, { label: `Module ${ch.module}` }]} />
        <header className="mb-6 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="chip border-sky-300 text-sky-800 dark:border-sky-800 dark:text-sky-300">Module {ch.module}</span>
            <span className="chip border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400">{ch.domain}</span>
            <span className="chip border-violet-300 text-violet-700 dark:border-violet-800 dark:text-violet-300">{ch.difficulty}</span>
            <span className="flex items-center gap-1 text-slate-500">
              <Clock size={12} aria-hidden /> {ch.readingMinutes} min
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">{ch.title}</h1>
          <p className="mt-2 max-w-3xl text-slate-600 dark:text-slate-400">{ch.description}</p>
          <div className="no-print mt-4 flex flex-wrap gap-2">
            <button className={completed ? 'btn border-emerald-500 text-emerald-700 dark:text-emerald-400' : 'btn'} onClick={() => actions.toggleComplete(ch.id)} aria-pressed={!!completed}>
              {completed ? <CheckCircle2 size={16} /> : <Circle size={16} />} {completed ? 'Completed' : 'Mark as complete'}
            </button>
            <button className="btn" aria-pressed={isBm(ch.id)} onClick={() => actions.toggleBookmark({ id: ch.id, kind: 'chapter', path: `/learn/${ch.id}`, title: `${ch.module}. ${ch.title}` })}>
              {isBm(ch.id) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} {isBm(ch.id) ? 'Bookmarked' : 'Bookmark'}
            </button>
            <button className="btn" onClick={() => window.print()}>
              <Printer size={16} /> Print / PDF
            </button>
          </div>
        </header>

        {ch.prerequisites.length > 0 && (
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
            <span className="font-medium">Prerequisites: </span>
            {ch.prerequisites.map((p, i) => {
              const c = chapterById.get(p);
              return c ? (
                <span key={p}>
                  {i > 0 && ', '}
                  <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${p}`}>
                    {c.module}. {c.title}
                  </Link>
                </span>
              ) : null;
            })}
          </p>
        )}

        <section id="summary" className="card mb-8 scroll-mt-20 border-l-4 border-l-sky-500 p-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Summary</h2>
          <Markdown>{ch.summary}</Markdown>
        </section>

        {(ch.calculators.length > 0 || ch.simulators.length > 0) && (
          <div className="no-print mb-8 flex flex-wrap gap-2">
            {ch.calculators.map((cid) => {
              const c = calculatorById.get(cid);
              return c ? (
                <Link key={cid} to={`/calculators/${cid}`} className="chip border-emerald-300 bg-emerald-50 py-1 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  ⨍ {c.title}
                </Link>
              ) : null;
            })}
            {ch.simulators.map((sid) => {
              const s = sid === 'playground' ? { id: 'playground', title: 'Image playground' } : SIMULATORS.find((x) => x.id === sid);
              return s ? (
                <Link key={sid} to={sid === 'playground' ? '/playground' : `/simulators/${sid}`} className="chip border-violet-300 bg-violet-50 py-1 text-violet-800 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300">
                  ▶ {s.title}
                </Link>
              ) : null;
            })}
          </div>
        )}

        {ch.sections.map((s) => (
          <section key={s.id} id={s.id} className="group mb-10 scroll-mt-20">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
              <button
                className="no-print mt-1 text-slate-400 opacity-60 hover:text-sky-600 group-hover:opacity-100"
                aria-label={`Bookmark section ${s.title}`}
                aria-pressed={isBm(`${ch.id}#${s.id}`)}
                onClick={() => actions.toggleBookmark({ id: `${ch.id}#${s.id}`, kind: 'section', path: `/learn/${ch.id}?s=${s.id}`, title: `${s.title} — ${ch.title}` })}
              >
                {isBm(`${ch.id}#${s.id}`) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
              </button>
            </div>
            <div className="mt-3">
              <Markdown>{s.body}</Markdown>
            </div>
          </section>
        ))}

        <section id="worked-examples" className="mb-10 scroll-mt-20">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">Worked examples</h2>
          <div className="space-y-4">
            {ch.workedExamples.map((w, i) => (
              <div key={i} className="card p-4">
                <h3 className="mb-2 font-semibold">
                  Example {i + 1}: {w.title}
                </h3>
                <Markdown>{w.problem}</Markdown>
                <details className="mt-3" open>
                  <summary className="cursor-pointer text-sm font-medium text-sky-700 dark:text-sky-400">Solution</summary>
                  <div className="mt-2 border-l-2 border-sky-300 pl-3 dark:border-sky-800">
                    <Markdown>{w.solution}</Markdown>
                  </div>
                </details>
              </div>
            ))}
          </div>
        </section>

        <section id="revision" className="mb-10 scroll-mt-20">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">Revision questions</h2>
          <ol className="space-y-2">
            {ch.revisionQuestions.map((r, i) => (
              <li key={i} className="card p-3">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    {i + 1}. <Markdown className="inline [&_p]:inline">{r.q}</Markdown>
                  </summary>
                  <div className="mt-2 text-sm">
                    <Markdown>{r.a}</Markdown>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>

        <section id="exercises" className="mb-10 scroll-mt-20">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">Practical exercises</h2>
          <div className="space-y-3">
            {ch.exercises.map((e, i) => {
              const key = `${ch.id}:${i}`;
              return (
                <div key={i} className="card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold">{e.title}</h3>
                    <button className={exercisesDone[key] ? 'btn border-emerald-500 text-emerald-700 dark:text-emerald-400' : 'btn'} aria-pressed={!!exercisesDone[key]} onClick={() => actions.toggleExercise(key)}>
                      {exercisesDone[key] ? <CheckCircle2 size={14} /> : <Circle size={14} />} {exercisesDone[key] ? 'Done' : 'Mark done'}
                    </button>
                  </div>
                  <Markdown>{e.task}</Markdown>
                  {e.hint && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-sm text-sky-700 dark:text-sky-400">Hint / model answer</summary>
                      <Markdown>{e.hint}</Markdown>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section id="quiz" className="no-print mb-10 scroll-mt-20">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">Quiz</h2>
          <Quiz questions={ch.quiz} storageKey={ch.id} />
          <p className="mt-2 text-sm">
            <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/flashcards?c=${ch.id}`}>
              Study {ch.flashcards.length} flashcards for this chapter →
            </Link>
          </p>
        </section>

        {ch.glossary.length > 0 && (
          <section id="glossary" className="mb-10 scroll-mt-20">
            <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">Key terms</h2>
            <dl className="grid gap-2 sm:grid-cols-2">
              {ch.glossary.map((g) => (
                <div key={g.term} className="rounded border border-slate-200 p-2 text-sm dark:border-slate-800">
                  <dt className="font-semibold">{g.term}</dt>
                  <dd className="text-slate-600 dark:text-slate-400">{g.definition}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section id="references" className="mb-10 scroll-mt-20">
          <h2 className="mb-3 border-b border-slate-200 pb-2 text-xl font-semibold dark:border-slate-800">References</h2>
          <ul className="space-y-1 text-sm">
            {ch.references.map((r) => (
              <li key={r.url} className="flex items-start gap-2">
                <span className="chip mt-0.5 border-slate-300 text-slate-500 dark:border-slate-700">{r.kind}</span>
                <a href={r.url} target="_blank" rel="noreferrer noopener" className="text-sky-700 hover:underline dark:text-sky-400">
                  {r.title} <ExternalLink size={11} className="inline" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="no-print mb-10 xl:hidden">
          <NotesBox noteKey={ch.id} />
        </section>

        <nav className="no-print flex justify-between gap-4 border-t border-slate-200 pt-4 text-sm dark:border-slate-800" aria-label="Chapter navigation">
          {prev ? (
            <Link to={`/learn/${prev.id}`} className="text-sky-700 hover:underline dark:text-sky-400">
              ← {prev.module}. {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link to={`/learn/${next.id}`} className="text-right text-sky-700 hover:underline dark:text-sky-400">
              {next.module}. {next.title} →
            </Link>
          )}
        </nav>
      </article>

      <aside className="no-print sticky top-20 hidden max-h-[calc(100vh-6rem)] w-72 shrink-0 space-y-5 overflow-y-auto pb-6 xl:block" aria-label="Chapter tools">
        <div>
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">On this page</h2>
          <ul className="space-y-0.5 border-l border-slate-200 text-[13px] dark:border-slate-800">
            {toc.map((t) => (
              <li key={t.id}>
                <a href={`#/learn/${ch.id}?s=${t.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(t.id)?.scrollIntoView({ behavior: 'smooth' }); }} className="-ml-px block border-l border-transparent py-0.5 pl-3 text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                  {t.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
        {ch.keyFormulas.length > 0 && (
          <div>
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Key formulas</h2>
            <ul className="space-y-2">
              {ch.keyFormulas.map((f) => (
                <li key={f.label} className="rounded border border-slate-200 p-2 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">{f.label}</div>
                  <div tabIndex={0} className="overflow-x-auto text-sm">
                    <Tex>{f.tex}</Tex>
                  </div>
                </li>
              ))}
            </ul>
            <Link to="/formulas" className="mt-1 block text-xs text-sky-700 hover:underline dark:text-sky-400">
              Full formula library →
            </Link>
          </div>
        )}
        {ch.related.length > 0 && (
          <div>
            <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Related concepts</h2>
            <ul className="space-y-1 text-[13px]">
              {ch.related.map((r) => {
                const c = chapterById.get(r);
                return c ? (
                  <li key={r}>
                    <Link to={`/learn/${r}`} className="text-sky-700 hover:underline dark:text-sky-400">
                      {c.module}. {c.title}
                    </Link>
                  </li>
                ) : null;
              })}
            </ul>
          </div>
        )}
        <NotesBox noteKey={ch.id} />
      </aside>
    </div>
  );
}
