import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'autoUpdate' is simplest for a reading app: a new deploy replaces
      // the cached shell on next load without prompting the user mid-book.
      registerType: 'autoUpdate',
      // Registered ourselves in main.tsx (wrapped in try/catch, same as the
      // MSW registration a few lines above it) rather than via the plugin's
      // auto-injected script, which does not guard against registration
      // failure — Service Workers are unsupported or blocked in some real
      // hosting contexts (older browsers, restrictive webviews, sandboxed
      // iframes), and an unhandled rejection there must not be able to take
      // the app down.
      injectRegister: false,
      // Only ever active in a production build/preview. Dev must stay clear
      // of both MSW's mockServiceWorker.js and this plugin's SW at once —
      // see the plan's risk note on the two service workers coexisting.
      devOptions: { enabled: false },
      manifest: {
        name: 'Calibrary',
        short_name: 'Calibrary',
        description: 'A mobile-first e-book reader for a self-hosted Calibre Web library.',
        theme_color: '#e8e6e1',
        background_color: '#e8e6e1',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // Precache the app shell (JS/CSS/HTML) so the UI itself loads
        // offline. Downloaded book files are intentionally NOT handled by
        // Workbox — they're large blobs with their own eviction/quota logic
        // already implemented in bookCacheService's IndexedDB store, which
        // is a better fit than the Cache API for that use case.
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        runtimeCaching: [
          {
            // Library listing calls go through our own /proxy relay (see
            // server/index.mjs) — prefer fresh data when online, but fall
            // back to the last successful response when offline rather
            // than failing outright. Downloads/covers also hit /proxy but
            // are intentionally excluded (matched narrower below isn't
            // needed — Workbox's NetworkFirst here is fine for the smaller
            // OPDS feed responses; large blobs still round-trip the network
            // every time, which is correct since bookCacheService already
            // owns offline book storage).
            urlPattern: ({ url }) => url.pathname === '/proxy',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'calibre-proxy',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: '127.0.0.1',
    // 5173 (Vite's usual default) can land inside Windows' dynamic port
    // exclusion range (Hyper-V/WSL2 reserve blocks of ephemeral ports that
    // shift over time) — when that happens `npm run dev` fails with
    // `EACCES: permission denied` on that exact port, which Vite's own
    // strictPort/auto-retry logic does NOT recover from (it only retries on
    // EADDRINUSE, not EACCES). 5190 is outside that range as of this
    // writing. If this ever collides again, either pick another free port
    // here (a quick way to check: `node -e "require('net').createServer().listen(PORT,'127.0.0.1',()=>console.log('ok')).on('error',e=>console.log(e.code))"`)
    // or, more permanently, restart Windows' NAT service as admin
    // (`net stop winnat && net start winnat`), which regenerates that
    // exclusion list.
    port: 5190,
    strictPort: true,
    proxy: {
      // Only /proxy is forwarded — to our own Express server (server/index.mjs,
      // started alongside Vite via `npm run dev`'s dev:proxy script), which
      // is the SAME code path production uses (see server/index.mjs's
      // comment for why this replaced an earlier per-target dev-only
      // proxy). It relays to whatever Calibre Web URL the browser asks for
      // via /proxy?url=..., not a fixed target — works for any user's own
      // server, not just one hardcoded at build time.
      '/proxy': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        // main.tsx only ever reaches the mocks/* dynamic import when
        // VITE_USE_MOCK_API is 'true', so by default this code is dead in a
        // real-server production build — but Rollup's chunking decides
        // whether a dynamically-imported module graph gets its own async
        // chunk purely from static import() analysis, before minification
        // can prove a call site unreachable; left to its own heuristics it
        // merged mocks (and its heavy deps, jszip/pdf-lib/msw, used only to
        // synthesize fixture EPUB/PDF files) straight into the main chunk,
        // nearly doubling initial bundle size. Forcing them into their own
        // chunk here guarantees that chunk is only ever fetched if the
        // dynamic import actually executes (mock mode on) — never in a
        // VITE_USE_MOCK_API=false build.
        manualChunks(id) {
          if (
            id.includes('/src/mocks/') ||
            /node_modules[\\/](jszip|pdf-lib|msw)[\\/]/.test(id)
          ) {
            return 'mocks';
          }
        },
      },
    },
  },
})
