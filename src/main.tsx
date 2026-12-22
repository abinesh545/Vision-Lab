import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import './styles.css';
import App from './App';

// Hash routing: GitHub Pages serves only index.html at the root of the
// project sub-path, so deep links and refreshes must not hit the server.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);

// Offline PWA only when served over http(s); the standalone file:// build skips it.
if ('serviceWorker' in navigator && import.meta.env.PROD && !import.meta.env.VITE_STANDALONE && location.protocol.startsWith('http')) {
  import('virtual:pwa-register').then((m) => m.registerSW({ immediate: true })).catch(() => undefined);
}
