# Calibrary

A mobile-first, e-ink/night-mode e-book reader (EPUB + PDF) that reads from a self-hosted [Calibre Web](https://github.com/janeczku/calibre-web) library. Built to be installed/self-hosted by anyone and pointed at their own server, not just one operator's.

## Stack

React 18 + TypeScript + Vite · Tailwind CSS · Zustand · React Query · Axios · Epub.js · pdf.js · IndexedDB (`idb`) · MSW (mock API) · `vite-plugin-pwa` · a small Express server (`server/index.mjs`) for static hosting + a same-origin proxy relay.

See the inline comments in `src/services/calibre/` for how the mock⇄real client swap works, `server/index.mjs` for the proxy relay, and `docs/DEPLOY.md` for deployment.

## Getting started

```bash
npm install
npm run dev
```

Runs **two processes together** (via `concurrently`): the Vite dev server (`http://127.0.0.1:5173`) and a local instance of `server/index.mjs` on port 3000, which Vite forwards `/proxy` requests to. By default (`.env.development`) the app runs against a **mocked Calibre Web API** (via MSW, with an Axios-adapter fallback for environments where Service Workers can't register) — no real server needed, and the proxy isn't exercised at all in mock mode. The Setup screen accepts any URL/credentials in mock mode.

## Connecting to a real Calibre Web server

Real Calibre Web speaks OPDS (an Atom/XML catalog format), not a JSON REST API — see `src/services/calibre/opdsCalibreClient.ts` for what's confirmed vs. assumed about the exact route shapes (confirmed against one real instance; some paths, like search, are a best guess pending live testing).

1. Set `VITE_USE_MOCK_API=false` (e.g. in `.env.development.local` for local testing, or at build time for a deploy — see `Dockerfile`).
2. `npm run dev` (local) or build+deploy (see `docs/DEPLOY.md`).
3. On the Setup screen, enter your Calibre Web server's **real URL** (e.g. `https://your-server.example.com`) and credentials.

### Why there's a proxy at all

Real Calibre Web isn't CORS-friendly to arbitrary browser origins by default, so the browser can't call it directly from this app's origin. `server/index.mjs` exposes a generic `GET /proxy?url=<encoded-calibre-web-url>` relay: the browser calls its own origin (no CORS issue), the server forwards to whatever URL was asked for, and relays the response back. It's generic — not fixed to one operator's server — specifically so this app works for any self-hoster pointing it at their own library, with baseline abuse guardrails (only `/opds/` paths, only `http(s)`, private/loopback/link-local hosts rejected). This is why the app ships with a small Node server rather than being pure static files — see `docs/DEPLOY.md`.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server + local proxy server together (mock API on by default) |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run start` | Run the production server (serves `dist/` + `/proxy`) — what Docker runs |
| `npm run preview` | Build then run `start` locally |
| `npm run lint` | ESLint |

## Project structure

```
server/
└── index.mjs      # static hosting + the generic /proxy relay (production and dev)
src/
├── components/    # layout, library, reader UI
├── pages/         # SetupPage, LibraryPage, ReaderPage (route-level)
├── hooks/         # useCalibreAPI (React Query), useAuthenticatedImageUrl, useDebouncedValue
├── services/
│   ├── calibre/   # ICalibreClient interface + two implementations:
│   │               #   httpCalibreClient (mock-mode REST) and
│   │               #   opdsCalibreClient (real Calibre Web, via OPDS + /proxy)
│   ├── storage/   # IndexedDB schema (db.ts), offline book cache, config obfuscation
│   ├── reader/    # epub/pdf integration services, progress persistence
│   └── sync/      # server-sync seam (stub today)
├── stores/        # Zustand: auth, settings (theme/font), reader session, library filters
└── mocks/         # MSW handlers + fixtures + Axios-adapter fallback (dev-mode only, code-split out of prod)
```

## Known limitations / follow-ups

- **OPDS route assumptions unverified end-to-end.** `/opds/new` (listing) and Basic Auth are confirmed against a real server; the search route and pagination behavior are best-effort per the OPDS spec/Calibre Web's known conventions, not yet confirmed live.
- **No single-book lookup endpoint.** Real Calibre Web has no confirmed "get one book by id" route, so opening a book always goes through the library grid (which passes the book's data via router state) — a bare deep link to `/reader/:id/:format` without that state will show a loading title indefinitely.
- **PDF night mode** is a canvas `filter: invert()` approximation, not true re-theming (PDF pages are fixed raster content).
- **`/proxy` guardrails are basic**, not exhaustive SSRF hardening: hostname-based blocklist (loopback/private/link-local ranges), not DNS-rebinding-proof. Reasonable for a self-hosted single-operator deployment; reconsider before exposing a shared/multi-tenant instance publicly.
- **Server-side progress sync** (`services/sync/syncService.ts`) is a no-op stub; local IndexedDB is the source of truth today.
- Password storage uses reversible obfuscation, not real encryption (see in-app copy on the Setup screen).
