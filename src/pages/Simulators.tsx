import { lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SIMULATORS } from '../sim/meta';
import { chapterById } from '../content';
import { Breadcrumbs } from '../components/Layout';
import { PageHeader } from '../components/ui';
import NotFound from './NotFound';

const COMPONENTS: Record<string, React.LazyExoticComponent<() => React.JSX.Element>> = {
  'optical-bench': lazy(() => import('../sim/OpticalBench')),
  sensor: lazy(() => import('../sim/SensorSim')),
  bayer: lazy(() => import('../sim/BayerSim')),
  memory: lazy(() => import('../sim/MemoryInspector')),
  usb: lazy(() => import('../sim/UsbSim')),
  stereo: lazy(() => import('../sim/StereoSim')),
  'laser-profile': lazy(() => import('../sim/LaserProfileSim')),
  'bandwidth-pipeline': lazy(() => import('../sim/BandwidthPipeline')),
};

export function SimulatorsIndex() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Interactive simulation laboratory" subtitle="Engineering simulations built on the same tested functions as the calculators. Each states the limits of its model." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SIMULATORS.map((s) => (
          <Link key={s.id} to={`/simulators/${s.id}`} className="card block p-4 hover:border-sky-400 hover:shadow-sm">
            <div className="font-medium">{s.title}</div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{s.description}</p>
            <p className="mt-2 text-xs text-slate-500">Module {chapterById.get(s.chapter)?.module}</p>
          </Link>
        ))}
        <Link to="/playground" className="card block p-4 hover:border-sky-400 hover:shadow-sm">
          <div className="font-medium">Image processing playground</div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Process your own images: filters, thresholds, edges, morphology, blobs, compression and RAW decoding.</p>
        </Link>
      </div>
    </div>
  );
}

export function SimulatorPage() {
  const { id = '' } = useParams();
  const meta = SIMULATORS.find((s) => s.id === id);
  const C = COMPONENTS[id];
  if (!meta || !C) return <NotFound />;
  const ch = chapterById.get(meta.chapter);
  return (
    <div className="mx-auto max-w-7xl">
      <Breadcrumbs items={[{ label: 'Simulators', to: '/simulators' }, { label: meta.title }]} />
      <PageHeader title={meta.title} subtitle={<>{meta.description} {ch && <>Theory: <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/learn/${ch.id}`}>Module {ch.module} — {ch.title}</Link>.</>}</>} />
      <Suspense fallback={<p className="text-sm text-slate-500">Loading simulator…</p>}>
        <C />
      </Suspense>
    </div>
  );
}
