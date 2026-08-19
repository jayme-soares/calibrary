# Calibre Reader

A mobile-first, e-ink/night-mode e-book reader (EPUB + PDF) that reads from a self-hosted [Calibre Web](https://github.com/janeczku/calibre-web) library.

## Stack

React 18 + TypeScript + Vite · Tailwind CSS · Zustand · React Query · Axios · Epub.js · pdf.js · IndexedDB (`idb`) · MSW (mock API) · `vite-plugin-pwa`.

See the inline comments in `src/services/calibre/` for how the mock⇄real API swap works, and `docs/DEPLOY.md` for deployment.

## Getting started

```bash
npm install
npm run dev
```

Opens at `http://127.0.0.1:5173`. By default (`.env.development`) the app runs against a **mocked Calibre Web API** (via MSW, with an Axios-adapter fallback for environments where Service Workers can't register) — no real server needed. The Setup screen accepts any URL/credentials in this mode.

## Connecting to a real Calibre Web server

1. Create `.env.production.local` (or edit `.env.production`) with:
   ```
   VITE_USE_MOCK_API=false
   ```
2. Build (`npm run build`) and deploy `dist/` — see [`docs/DEPLOY.md`](docs/DEPLOY.md).
3. On the Setup screen, enter your Calibre Web server's URL and credentials.

Calibre Web is not CORS-friendly to arbitrary frontend origins by default — see the CORS section in `docs/DEPLOY.md` for the recommended same-origin reverse-proxy fix (`nginx.conf` already includes an `/api/` proxy block, disabled by default).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with HMR (mock API on by default) |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |

## Project structure

```
src/
├── components/    # layout, library, reader UI
├── pages/         # SetupPage, LibraryPage, ReaderPage (route-level)
├── hooks/         # useCalibreAPI (React Query), useDebouncedValue
├── services/
│   ├── calibre/   # ICalibreClient interface + the one implementation (httpCalibreClient)
│   ├── storage/   # IndexedDB schema (db.ts), offline book cache, config obfuscation
│   ├── reader/    # epub/pdf integration services, progress persistence
│   └── sync/      # server-sync seam (stub today)
├── stores/        # Zustand: auth, settings (theme/font), reader session, library filters
└── mocks/         # MSW handlers + fixtures + Axios-adapter fallback (dev-mode only, code-split out of prod)
```

## Known limitations / follow-ups

- **PDF night mode** is a canvas `filter: invert()` approximation, not true re-theming (PDF pages are fixed raster content).
- **Cover images** are served as plain `<img src>` URLs and can't carry basic-auth headers — fine for the mock (data URIs), but a real server requiring auth on cover requests will need the same blob-fetch pattern used for downloads.
- **Server-side progress sync** (`services/sync/syncService.ts`) is a no-op stub; local IndexedDB is the source of truth today.
- Password storage uses reversible obfuscation, not real encryption (see in-app copy on the Setup screen).
