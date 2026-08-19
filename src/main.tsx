import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/globals.css';
import './styles/reader.css';
import App from './App.tsx';

/**
 * MSW is imported dynamically and only started when VITE_USE_MOCK_API is
 * true. The dynamic import alone doesn't keep it out of a "real server"
 * production bundle — Rollup's default chunking can still merge a
 * dynamically-imported, otherwise-unreferenced module graph into the main
 * chunk regardless of whether the call site is ever reached at runtime. It's
 * `vite.config.ts`'s `build.rollupOptions.output.manualChunks` that forces
 * mocks/* (and jszip/pdf-lib/msw) into their own chunk, so it's only ever
 * fetched when this import() actually executes (VITE_USE_MOCK_API=true).
 */
async function enableMockingIfNeeded() {
  if (import.meta.env.VITE_USE_MOCK_API !== 'true') return;
  try {
    const { worker } = await import('./mocks/browser');
    await worker.start({
      onUnhandledRequest: 'bypass',
      serviceWorker: { url: '/mockServiceWorker.js' },
    });
  } catch (err) {
    // Service Worker registration can legitimately fail in restrictive
    // hosting contexts (sandboxed preview iframes, some embedded webviews,
    // insecure contexts). Fall back to a same-fixtures Axios adapter so the
    // app is still fully usable in mock mode — see
    // mocks/axiosFallbackAdapter.ts for why this exists alongside MSW rather
    // than replacing it.
    console.warn(
      '[mocks] MSW Service Worker failed to register; falling back to an Axios-level mock adapter.',
      err
    );
    const [{ mockAxiosAdapter }, { setMockAdapterFallback }] = await Promise.all([
      import('./mocks/axiosFallbackAdapter'),
      import('./services/calibre/httpCalibreClient'),
    ]);
    setMockAdapterFallback(mockAxiosAdapter);
  }
}

/**
 * Registered manually (vite.config.ts sets `injectRegister: false`) instead
 * of via the plugin's auto-injected script, specifically so registration
 * failure — Service Workers are unsupported/blocked in some real hosting
 * contexts, not just this dev sandbox — is caught rather than left as an
 * unhandled rejection. Production-only: devOptions.enabled is false, and
 * dev must stay clear of both MSW's SW and this one at once regardless.
 */
async function registerPwaServiceWorkerIfNeeded() {
  if (!import.meta.env.PROD) return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({ immediate: true });
  } catch (err) {
    console.warn('[pwa] Service Worker registration failed; app remains fully usable online.', err);
  }
}

Promise.all([enableMockingIfNeeded(), registerPwaServiceWorkerIfNeeded()]).finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
