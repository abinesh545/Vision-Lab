import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import Dashboard from './pages/Dashboard';
import NotFound from './pages/NotFound';

const ChapterPage = lazy(() => import('./pages/ChapterPage'));
const CalculatorsIndex = lazy(() => import('./pages/Calculators').then((m) => ({ default: m.CalculatorsIndex })));
const CalculatorPage = lazy(() => import('./pages/Calculators').then((m) => ({ default: m.CalculatorPage })));
const SimulatorsIndex = lazy(() => import('./pages/Simulators').then((m) => ({ default: m.SimulatorsIndex })));
const SimulatorPage = lazy(() => import('./pages/Simulators').then((m) => ({ default: m.SimulatorPage })));
const Playground = lazy(() => import('./pages/Playground'));
const Formulas = lazy(() => import('./pages/Formulas'));
const Troubleshooting = lazy(() => import('./pages/Troubleshooting'));
const KnowledgeGraph = lazy(() => import('./pages/KnowledgeGraph'));
const Glossary = lazy(() => import('./pages/Learning').then((m) => ({ default: m.Glossary })));
const Flashcards = lazy(() => import('./pages/Learning').then((m) => ({ default: m.Flashcards })));
const Revision = lazy(() => import('./pages/Learning').then((m) => ({ default: m.Revision })));
const NotesPage = lazy(() => import('./pages/Learning').then((m) => ({ default: m.NotesPage })));
const HistoryPage = lazy(() => import('./pages/Learning').then((m) => ({ default: m.HistoryPage })));
const SettingsPage = lazy(() => import('./pages/Learning').then((m) => ({ default: m.SettingsPage })));

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<p className="p-4 text-sm text-slate-500" role="status">Loading…</p>}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/learn/:id" element={<ChapterPage />} />
          <Route path="/calculators" element={<CalculatorsIndex />} />
          <Route path="/calculators/:id" element={<CalculatorPage />} />
          <Route path="/simulators" element={<SimulatorsIndex />} />
          <Route path="/simulators/:id" element={<SimulatorPage />} />
          <Route path="/playground" element={<Playground />} />
          <Route path="/formulas" element={<Formulas />} />
          <Route path="/troubleshooting" element={<Troubleshooting />} />
          <Route path="/graph" element={<KnowledgeGraph />} />
          <Route path="/glossary" element={<Glossary />} />
          <Route path="/flashcards" element={<Flashcards />} />
          <Route path="/revision" element={<Revision />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
