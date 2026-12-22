import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Calculator, ChevronDown, ChevronRight, Cpu, FlaskConical, GraduationCap, Home, Image, Layers, Library, Menu, Moon, Network, Search, Settings, Sigma, Sun, Wrench, X, Bookmark, History, Printer, Repeat2 } from 'lucide-react';
import { chaptersByDomain } from '../content';
import { search, type SearchDoc } from '../lib/search';
import { getTheme, setTheme, useData } from '../store/store';

const TOOLS = [
  { to: '/', label: 'Dashboard', icon: Home, end: true },
  { to: '/graph', label: 'System map', icon: Network },
  { to: '/calculators', label: 'Calculators', icon: Calculator },
  { to: '/simulators', label: 'Simulators', icon: FlaskConical },
  { to: '/playground', label: 'Image playground', icon: Image },
  { to: '/formulas', label: 'Formula library', icon: Sigma },
  { to: '/troubleshooting', label: 'Troubleshooting', icon: Wrench },
];
const LEARNING = [
  { to: '/revision', label: 'Revision & quizzes', icon: GraduationCap },
  { to: '/flashcards', label: 'Flashcards', icon: Repeat2 },
  { to: '/glossary', label: 'Glossary', icon: Library },
  { to: '/notes', label: 'Bookmarks & notes', icon: Bookmark },
  { to: '/history', label: 'Calculation history', icon: History },
  { to: '/settings', label: 'Backup & settings', icon: Settings },
];

const navCls = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${isActive ? 'bg-sky-100 font-medium text-sky-900 dark:bg-sky-900/40 dark:text-sky-100' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`;

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const completed = useData((d) => d.completed);
  const loc = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('visionlab:nav') ?? '{}');
    } catch {
      return {};
    }
  });
  const toggle = (k: string) =>
    setOpen((o) => {
      const n = { ...o, [k]: !(o[k] ?? true) };
      try {
        localStorage.setItem('visionlab:nav', JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });
  return (
    <nav aria-label="Main navigation" className="flex h-full flex-col gap-4 overflow-y-auto px-3 py-4 text-sm">
      <div className="space-y-0.5">
        {TOOLS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={navCls} onClick={onNavigate}>
            <t.icon size={16} aria-hidden /> {t.label}
          </NavLink>
        ))}
      </div>
      <div>
        <div className="mb-1 flex items-center gap-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <BookOpen size={13} aria-hidden /> Knowledge base
        </div>
        {chaptersByDomain.map((g) => {
          const isOpen = open[g.domain] ?? true;
          const done = g.chapters.filter((c) => completed[c.id]).length;
          return (
            <div key={g.domain} className="mb-1">
              <button className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" aria-expanded={isOpen} onClick={() => toggle(g.domain)}>
                <span className="flex items-center gap-1">
                  {isOpen ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
                  {g.domain}
                </span>
                <span className="text-[10px] font-normal text-slate-400">
                  {done}/{g.chapters.length}
                </span>
              </button>
              {isOpen && (
                <ul className="ml-2 border-l border-slate-200 pl-2 dark:border-slate-800">
                  {g.chapters.map((c) => (
                    <li key={c.id}>
                      <NavLink to={`/learn/${c.id}`} className={({ isActive }) => `flex items-start gap-1.5 rounded px-2 py-1 text-[13px] leading-snug ${isActive || loc.pathname === `/learn/${c.id}` ? 'bg-sky-50 font-medium text-sky-900 dark:bg-sky-900/30 dark:text-sky-100' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`} onClick={onNavigate}>
                        <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${completed[c.id] ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'}`} aria-label={completed[c.id] ? 'completed' : 'not completed'} />
                        <span>
                          <span className="text-slate-400">{c.module}.</span> {c.title}
                        </span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <div className="space-y-0.5">
        <div className="mb-1 flex items-center gap-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <Layers size={13} aria-hidden /> Learning
        </div>
        {LEARNING.map((t) => (
          <NavLink key={t.to} to={t.to} className={navCls} onClick={onNavigate}>
            <t.icon size={16} aria-hidden /> {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => search(q), [q]);
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0);
      setSel(0);
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);
  if (!open) return null;
  const go = (d: SearchDoc) => {
    nav(d.path);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search" onClick={onClose}>
      <div className="card w-full max-w-2xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-800">
          <Search size={18} className="text-slate-400" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search chapters, formulas, calculators, troubleshooting, glossary…"
            aria-label="Search query"
            className="w-full bg-transparent py-3 text-sm outline-none"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSel((s) => Math.min(results.length - 1, s + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === 'Enter' && results[sel]) go(results[sel]);
              else if (e.key === 'Escape') onClose();
            }}
          />
          <button className="text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Close search">
            <X size={18} />
          </button>
        </div>
        <ul className="max-h-[60vh] overflow-y-auto p-1" role="listbox" aria-label="Results">
          {q && results.length === 0 && <li className="p-4 text-sm text-slate-500">No results.</li>}
          {results.map((r, i) => (
            <li key={r.kind + r.id} role="option" aria-selected={i === sel}>
              <button className={`flex w-full items-start gap-3 rounded px-3 py-2 text-left ${i === sel ? 'bg-sky-50 dark:bg-sky-900/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`} onMouseEnter={() => setSel(i)} onClick={() => go(r)}>
                <span className="chip mt-0.5 w-24 shrink-0 justify-center border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-400">{r.kind}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  <span className="block truncate text-xs text-slate-500">{r.context}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800">↑↓ to navigate · Enter to open · Esc to close</div>
      </div>
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [mobileNav, setMobileNav] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => (typeof document !== 'undefined' ? getTheme() : 'light'));
  const loc = useLocation();
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  useEffect(() => {
    setMobileNav(false);
    if (!loc.search.includes('s=')) window.scrollTo(0, 0);
  }, [loc.pathname, loc.search]);
  return (
    <div className="flex min-h-full flex-col">
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <button className="rounded p-1.5 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800" onClick={() => setMobileNav(true)} aria-label="Open navigation">
          <Menu size={20} />
        </button>
        <Link to="/" className="flex items-center gap-2">
          <Cpu size={22} className="text-sky-600" aria-hidden />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">VisionLab</span>
            <span className="hidden text-[11px] text-slate-500 sm:block">Machine Vision Engineering</span>
          </span>
        </Link>
        <button onClick={() => setSearchOpen(true)} className="ml-auto flex w-full max-w-md items-center gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-left text-sm text-slate-500 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900" aria-label="Search (Ctrl+K)">
          <Search size={15} aria-hidden /> <span className="flex-1 truncate">Search…</span>
          <kbd className="hidden rounded border border-slate-300 px-1 text-[10px] sm:inline dark:border-slate-700">Ctrl K</kbd>
        </button>
        <button className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => window.print()} aria-label="Print or save as PDF" title="Print / Save as PDF">
          <Printer size={18} />
        </button>
        <button
          className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          onClick={() => {
            const t = theme === 'dark' ? 'light' : 'dark';
            setTheme(t);
            setThemeState(t);
          }}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>
      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-72 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-950">
          <Sidebar />
        </aside>
        {mobileNav && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMobileNav(false)} />
            <div className="absolute inset-y-0 left-0 w-80 max-w-[85vw] bg-white shadow-xl dark:bg-slate-950">
              <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3 dark:border-slate-800">
                <span className="font-semibold">Navigation</span>
                <button onClick={() => setMobileNav(false)} aria-label="Close navigation" className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X size={20} />
                </button>
              </div>
              <div className="h-[calc(100%-3.5rem)]">
                <Sidebar onNavigate={() => setMobileNav(false)} />
              </div>
            </div>
          </div>
        )}
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="no-print mb-2 text-xs text-slate-500">
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link to="/" className="hover:text-slate-800 dark:hover:text-slate-200">
            Home
          </Link>
        </li>
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1">
            <ChevronRight size={12} aria-hidden />
            {it.to ? (
              <Link to={it.to} className="hover:text-slate-800 dark:hover:text-slate-200">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-slate-700 dark:text-slate-300">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
