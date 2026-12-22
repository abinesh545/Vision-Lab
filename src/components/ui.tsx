import { useId, type ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions, crumbs }: { title: string; subtitle?: ReactNode; actions?: ReactNode; crumbs?: ReactNode }) {
  return (
    <div className="mb-6">
      {crumbs}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h1>
          {subtitle && <div className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400 [&_a]:underline">{subtitle}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, children, className = '', actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`card p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Slider({ label, value, min, max, step = 1, unit, onChange, format, log }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; format?: (v: number) => string; log?: boolean }) {
  const id = useId();
  const toPos = (v: number) => (log ? (Math.log(v) - Math.log(min)) / (Math.log(max) - Math.log(min)) : (v - min) / (max - min));
  const fromPos = (p: number) => (log ? Math.exp(Math.log(min) + p * (Math.log(max) - Math.log(min))) : min + p * (max - min));
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="label">
          {label}
        </label>
        <span className="mono text-xs text-slate-700 dark:text-slate-300">
          {format ? format(value) : value}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="w-full accent-sky-600"
        min={log ? 0 : min}
        max={log ? 1000 : max}
        step={log ? 1 : step}
        value={log ? Math.round(toPos(value) * 1000) : value}
        aria-valuetext={`${format ? format(value) : value}${unit ? ' ' + unit : ''}`}
        onChange={(e) => {
          const raw = Number(e.target.value);
          if (log) {
            const v = fromPos(raw / 1000);
            const rounded = step ? Math.round(v / step) * step : v;
            onChange(Math.min(max, Math.max(min, rounded)));
          } else onChange(raw);
        }}
      />
    </div>
  );
}

export function NumberField({ label, value, onChange, unit, min, max, step, help }: { label: string; value: number; onChange: (v: number) => void; unit?: string; min?: number; max?: number; step?: number; help?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {unit && <span className="text-slate-400">[{unit}]</span>}
      </label>
      <input id={id} type="number" className="input" value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step ?? 'any'} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
      {help && <p className="mt-0.5 text-[11px] text-slate-500">{help}</p>}
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-sky-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export function Stat({ label, value, hint, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'good' | 'bad' | 'warn' }) {
  const toneCls = { default: 'text-slate-900 dark:text-white', good: 'text-emerald-700 dark:text-emerald-400', bad: 'text-red-700 dark:text-red-400', warn: 'text-amber-700 dark:text-amber-400' }[tone];
  return (
    <div className="rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mono text-base font-semibold ${toneCls}`}>{value}</div>
      {hint && <div className="text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}

const CALLOUT_STYLES: Record<string, { label: string; cls: string }> = {
  VERIFIED: { label: 'Verified specification', cls: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' },
  PRINCIPLE: { label: 'Engineering principle', cls: 'border-sky-500 bg-sky-50 dark:bg-sky-950/40' },
  MODEL: { label: 'Simplified model', cls: 'border-violet-500 bg-violet-50 dark:bg-violet-950/40' },
  CALCULATED: { label: 'Calculated value', cls: 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40' },
  ASSUMPTION: { label: 'Assumption', cls: 'border-amber-500 bg-amber-50 dark:bg-amber-950/40' },
  ESTIMATE: { label: 'Estimate', cls: 'border-orange-500 bg-orange-50 dark:bg-orange-950/40' },
  MEASURED: { label: 'Measured value', cls: 'border-teal-500 bg-teal-50 dark:bg-teal-950/40' },
  MISCONCEPTION: { label: 'Common misconception', cls: 'border-rose-500 bg-rose-50 dark:bg-rose-950/40' },
  TROUBLESHOOT: { label: 'Troubleshooting', cls: 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40' },
  WARNING: { label: 'Warning', cls: 'border-red-600 bg-red-50 dark:bg-red-950/40' },
  NOTE: { label: 'Note', cls: 'border-slate-400 bg-slate-50 dark:bg-slate-900' },
};

export function calloutStyle(kind: string) {
  return CALLOUT_STYLES[kind] ?? CALLOUT_STYLES.NOTE;
}

export function Callout({ kind, children }: { kind: string; children: ReactNode }) {
  const s = calloutStyle(kind);
  return (
    <div className={`not-prose my-4 rounded-r-md border-l-4 px-4 py-2 text-sm ${s.cls}`} role="note">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">{s.label}</div>
      <div className="prose prose-sm prose-slate max-w-none dark:prose-invert">{children}</div>
    </div>
  );
}

export function KindBadge({ kind }: { kind: 'theoretical' | 'practical' | 'estimate' | 'assumption' }) {
  const cls = {
    theoretical: 'border-sky-300 text-sky-800 dark:border-sky-800 dark:text-sky-300',
    practical: 'border-emerald-300 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300',
    estimate: 'border-orange-300 text-orange-800 dark:border-orange-800 dark:text-orange-300',
    assumption: 'border-amber-300 text-amber-800 dark:border-amber-800 dark:text-amber-300',
  }[kind];
  return <span className={`chip ${cls}`}>{kind}</span>;
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${value === t.value ? 'border-sky-600 font-medium text-sky-700 dark:text-sky-400' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`}
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function ModelNote({ children }: { children: ReactNode }) {
  return <Callout kind="MODEL">{children}</Callout>;
}
