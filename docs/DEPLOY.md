# Deploying Calibre Reader

Two supported paths. Both serve a static build — this app has no server-side
runtime requirement beyond serving files and (optionally) proxying `/api/`.

## Option A — Docker + nginx (recommended default)

```bash
docker build -t calibre-reader .
docker run -d -p 3000:3000 --name calibre-reader calibre-reader
```

App is now at `http://<vps-host>:3000`. This mirrors the spec's default
port; if you're running this alongside an existing Calibre Web instance on
the same VPS (commonly port 8083), just map to a different host port:

```bash
docker run -d -p 8080:3000 --name calibre-reader calibre-reader
```

The image builds with `VITE_USE_MOCK_API=false` (see `Dockerfile`) — the
mock/fixture code (MSW, jszip, pdf-lib) is never fetched by real users; it's
code-split into its own chunk that's only requested when mock mode is on
(see `vite.config.ts`'s `manualChunks` and the comment in `src/main.tsx`).

## Option B — Static build served by any web server

```bash
npm ci
npm run build   # outputs to dist/
```

Copy `dist/` to any static host (existing nginx alongside Calibre Web,
Caddy, a CDN, etc.). Two things any host config MUST do, both already
handled by `nginx.conf` if you reuse it:

1. **SPA fallback** — serve `index.html` for any unmatched path (e.g.
   `/reader/12/epub` on a hard refresh), or deep links 404.
2. **No aggressive caching on `index.html`/`sw.js`/`manifest.webmanifest`** —
   only the content-hashed files under `/assets/` are safe to cache
   long-term; caching the entry files prevents users from ever seeing
   updates.

A Node/Express server is not required — only reach for one if you later add
server-side logic (e.g. a Node-based reverse proxy instead of nginx's).

## Connecting to a real Calibre Web server & CORS

Calibre Web is not CORS-friendly to arbitrary frontend origins out of the
box. Two ways to handle it, in order of preference:

1. **Same-origin reverse proxy (recommended)** — uncomment the `/api/`
   `location` block in `nginx.conf`, point `proxy_pass` at your Calibre Web
   instance, and set the Setup screen's Server URL to this app's own origin.
   The browser then only ever talks to one origin; nginx forwards `/api/`
   requests server-side, where CORS doesn't apply.
2. **CORS headers on the Calibre Web / its own reverse proxy** — if you
   don't control nginx here, configure `Access-Control-Allow-Origin` (and
   handle preflight `OPTIONS`) on the Calibre Web side instead.

## Verifying a deploy

- Load the app fresh, confirm the Setup screen appears (or Library, if a
  connection is already saved via a previous localStorage state on that
  origin).
- Hard-refresh a deep link like `/library` and a reader URL — both must load
  the app shell, not a 404 (tests the SPA fallback).
- Open DevTools → Application → Service Workers: `sw.js` should be
  `activated and running` after the first load (production build only —
  dev intentionally has no PWA service worker, see the plan's risk note on
  it coexisting with MSW's).
- Open a book, then DevTools → Network → toggle Offline, reload: the
  previously-opened book should still open and read correctly (IndexedDB
  cache).

**Not yet verified**: this app has been fully tested against the mocked
API only. The first real-Calibre-Web connection is a good moment to
double check `getCoverUrl()`'s assumed `/api/books/{id}/cover` path and the
exact JSON shape of `/api/books`/`/api/books/{id}` against your actual
Calibre Web version — see the `NOTE` comments in
`src/services/calibre/httpCalibreClient.ts`.
