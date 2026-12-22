import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Calculator, FlaskConical, Network, Wrench } from 'lucide-react';
import { chapterById, chapters, chaptersByDomain } from '../content';
import { calculators } from '../calc/registry';
import { useData } from '../store/store';
import { Card } from '../components/ui';

const SHORTCUTS = ['bandwidth', 'raw-size', 'storage', 'focal-length', 'fov', 'stereo-depth', 'laser-pitch', 'adc'];
const CASES = [
  { title: 'Precision dimensional inspection (±5 µm)', to: '/learn/m05' },
  { title: 'Conveyor & airport baggage dimensioning', to: '/learn/m25' },
  { title: 'Robot-mounted 3D line scanner @ 2500 mm/s', to: '/learn/m21' },
  { title: 'Industrial image bandwidth planning', to: '/learn/m15' },
  { title: 'USB & GigE interface troubleshooting', to: '/troubleshooting' },
  { title: 'Intel RealSense D405 stereo research setup', to: '/learn/m20' },
];
const JOURNEY = ['Object', 'Light', 'Lens', 'Sensor', 'Photodiode', 'Analog', 'ADC', 'RAW', 'ISP', 'Frame buffer', 'PHY', 'Cable', 'Host controller', 'DMA', 'RAM', 'Driver', 'SDK', 'App', 'Measurement', 'PLC / Robot'];

export default function Dashboard() {
  const completed = useData((d) => d.completed);
  const recent = useData((d) => d.recent);
  const bookmarks = useData((d) => d.bookmarks);
  const quiz = useData((d) => d.quizResults);
  const done = chapters.filter((c) => completed[c.id]).length;
  const pct = chapters.length ? Math.round((done / chapters.length) * 100) : 0;
  const next = (recent[0] && chapterById.get(recent[0].chapterId)) || chapters.find((c) => !completed[c.id]) || chapters[0];
  const quizAttempts = Object.values(quiz).reduce((a, r) => a + r.length, 0);
  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6">
        <h1 className="text-3xl font-semibold tracking-tight">VisionLab — Machine Vision Engineering</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">From photons to pixels, intelligence and industrial integration.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Learning progress">
          <div className="flex items-end gap-3">
            <div className="text-4xl font-semibold">{pct}%</div>
            <div className="pb-1 text-sm text-slate-500">{done} of {chapters.length} modules · {quizAttempts} quiz attempts</div>
          </div>
          <div className="mt-2 h-2 rounded bg-slate-200 dark:bg-slate-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Overall progress">
            <div className="h-2 rounded bg-sky-600" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-3 space-y-1 text-xs">
            {chaptersByDomain.map((g) => {
              const d = g.chapters.filter((c) => completed[c.id]).length;
              return (
                <li key={g.domain} className="flex items-center gap-2">
                  <span className="w-44 truncate text-slate-600 dark:text-slate-400">{g.domain}</span>
                  <span className="h-1.5 flex-1 rounded bg-slate-200 dark:bg-slate-800"><span className="block h-1.5 rounded bg-emerald-500" style={{ width: `${(d / g.chapters.length) * 100}%` }} /></span>
                  <span className="w-8 text-right text-slate-500">{d}/{g.chapters.length}</span>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title="Continue learning">
          {next && (
            <Link to={`/learn/${next.id}`} className="block rounded-md border border-sky-300 bg-sky-50 p-3 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:hover:bg-sky-900/40">
              <div className="text-xs text-sky-700 dark:text-sky-400">Module {next.module} · {next.domain}</div>
              <div className="font-medium">{next.title}</div>
              <div className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{next.description}</div>
            </Link>
          )}
          <h3 className="mb-1 mt-4 text-xs font-semibold uppercase text-slate-500">Recently viewed</h3>
          {recent.length === 0 ? <p className="text-sm text-slate-500">Nothing yet — start with Module 1.</p> : (
            <ul className="space-y-0.5 text-sm">
              {recent.slice(0, 5).map((r) => { const c = chapterById.get(r.chapterId); return c ? <li key={r.chapterId}><Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${c.id}`}>{c.module}. {c.title}</Link></li> : null; })}
            </ul>
          )}
        </Card>
        <Card title="Bookmarked concepts">
          {bookmarks.length === 0 ? <p className="text-sm text-slate-500">Bookmark chapters, sections or formulas to pin them here.</p> : (
            <ul className="space-y-0.5 text-sm">
              {bookmarks.slice(0, 8).map((b) => <li key={b.id} className="truncate"><Link className="text-sky-700 hover:underline dark:text-sky-400" to={b.path}>{b.title}</Link></li>)}
            </ul>
          )}
          <Link to="/notes" className="mt-2 inline-block text-xs text-slate-500 hover:underline">All bookmarks & notes →</Link>
        </Card>
      </div>

      <Card title={<span className="flex items-center gap-2"><Network size={15} /> System architecture — the data journey</span>} className="mt-4" actions={<Link to="/graph" className="text-xs text-sky-700 hover:underline dark:text-sky-400">Open interactive map →</Link>}>
        <ol className="flex flex-wrap items-center gap-1 text-xs">
          {JOURNEY.map((j, i) => (
            <li key={j} className="flex items-center gap-1">
              <span className="rounded border border-slate-300 px-2 py-1 dark:border-slate-700">{j}</span>
              {i < JOURNEY.length - 1 && <ArrowRight size={12} className="text-slate-400" aria-hidden />}
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Calculator size={15} /> Calculator shortcuts</span>} actions={<Link to="/calculators" className="text-xs text-sky-700 hover:underline dark:text-sky-400">All {calculators.length} →</Link>}>
          <div className="grid grid-cols-2 gap-2">
            {SHORTCUTS.map((id) => { const c = calculators.find((x) => x.id === id)!; return <Link key={id} to={`/calculators/${id}`} className="rounded border border-slate-200 px-2 py-1.5 text-sm hover:border-sky-400 dark:border-slate-800">{c.title}</Link>; })}
          </div>
        </Card>
        <Card title={<span className="flex items-center gap-2"><BookOpen size={15} /> Practical case studies</span>}>
          <ul className="space-y-1 text-sm">{CASES.map((c) => <li key={c.title}><Link className="text-sky-700 hover:underline dark:text-sky-400" to={c.to}>{c.title}</Link></li>)}</ul>
        </Card>
        <Card title={<span className="flex items-center gap-2"><FlaskConical size={15} /> Labs</span>}>
          <ul className="space-y-1 text-sm">
            <li><Link className="text-sky-700 hover:underline dark:text-sky-400" to="/simulators">8 interactive simulators</Link></li>
            <li><Link className="text-sky-700 hover:underline dark:text-sky-400" to="/playground">Image processing playground</Link></li>
            <li><Link className="text-sky-700 hover:underline dark:text-sky-400" to="/formulas">Formula library</Link></li>
            <li><Link className="flex items-center gap-1 text-sky-700 hover:underline dark:text-sky-400" to="/troubleshooting"><Wrench size={13} /> Troubleshooting guide</Link></li>
            <li><Link className="text-sky-700 hover:underline dark:text-sky-400" to="/revision">Revision sessions & flashcards</Link></li>
          </ul>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">All modules</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {chapters.map((c) => (
          <Link key={c.id} to={`/learn/${c.id}`} className="card block p-3 hover:border-sky-400">
            <div className="flex items-center justify-between text-xs text-slate-500"><span>Module {c.module} · {c.difficulty}</span>{completed[c.id] && <span className="text-emerald-600">✓ done</span>}</div>
            <div className="font-medium">{c.title}</div>
            <div className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{c.description}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
