# Deploying Calibrary

This app is meant to be installed by anyone and pointed at **their own**
Calibre Web server, chosen at runtime on the Setup screen — not one fixed
server baked in at build time. That's why it ships a small Node process
(`server/index.mjs`), not just static files: real Calibre Web isn't
CORS-friendly to arbitrary browser origins, and a generic same-origin proxy
relay is the only way to support "any user, any server" without every
self-hoster having to reconfigure CORS on their own Calibre Web instance.

## Option A — Docker (recommended default)

```bash
docker build -t calibre-reader .
docker run -d -p 3000:3000 --name calibre-reader calibre-reader
```

App is now at `http://<vps-host>:3000`. If you're running this alongside an
existing Calibre Web instance on the same VPS (commonly port 8083), map to a
different host port:

```bash
docker run -d -p 8080:3000 --name calibre-reader calibre-reader
```

The image builds with `VITE_USE_MOCK_API=false` (see `Dockerfile`) — the
mock/fixture code (MSW, jszip, pdf-lib) is never fetched by real users; it's
code-split into its own chunk that's only requested when mock mode is on
(see `vite.config.ts`'s `manualChunks` and the comment in `src/main.tsx`).

## Option B — Node directly (no Docker)

```bash
npm ci
VITE_USE_MOCK_API=false npm run build
npm run start   # runs server/index.mjs on :3000 (PORT env var to change)
```

`server/index.mjs` serves the built `dist/` **and** exposes `/proxy` — both
are required, so this can't be swapped for a static-file-only host (nginx,
a CDN, etc.) unless that host also runs `server/index.mjs` itself, or you
accept Option C below instead.

## Option C — Static hosting + CORS on your own Calibre Web (no Node at runtime)

If you'd rather not run any server-side process for this app, you can serve
`dist/` from any static host, but then **each user must enable CORS on
their own Calibre Web's reverse proxy** (nginx/Caddy in front of it) for
this app's origin, since there's no `/proxy` relay to sidestep it. This is
standard practice for self-hosted software but is an extra manual step per
installation — document it for your users if you go this route. Given the
app's actual goal (works out of the box for any user's server), Option A/B
is the recommended default.

## Optional: nginx in front of the Node app

`nginx.conf` is provided as an **optional** TLS-terminating/caching front
for the Docker container — it forwards everything (including `/proxy`) to
the Node app on `:3000`. It is not a replacement for `server/index.mjs`;
static-only nginx can no longer serve this app by itself (see above).

## The `/proxy` relay — what it does and doesn't allow

`GET /proxy?url=<encoded-absolute-calibre-web-url>`:

- Forwards the incoming request's `Authorization` header to the target and
  streams the response back — nothing is stored or logged server-side.
- Only `http(s)` targets, and only paths under `/opds/` — narrows the blast
  radius even if someone tries to abuse it for unrelated open-proxying.
- Rejects `localhost`/loopback/private (`10.*`, `192.168.*`,
  `172.16-31.*`)/link-local (`169.254.*`, which includes cloud metadata
  endpoints) hostnames, so the relay can't be used to pivot into the
  deploying operator's own network.
- **Not** DNS-rebinding-proof (a domain that resolves to a private IP only
  at request time would bypass the hostname check). Reasonable for a
  single-operator self-hosted deployment; harden further (resolve-then-check
  the IP, not just the hostname string) before exposing a shared/public
  multi-tenant instance.

## Verifying a deploy

- Load the app fresh, confirm the Setup screen appears (or Library, if a
  connection is already saved via a previous localStorage state on that
  origin).
- Hard-refresh a deep link like `/library` — must load the app shell, not a
  404 (tests the SPA fallback in `server/index.mjs`).
- On the Setup screen, enter your real Calibre Web URL/credentials, Test
  Connection — check the Network tab for the `/proxy?url=...` request's
  status if it fails; that tells you whether the problem is the relay
  itself (4xx from `/proxy`) or the upstream Calibre Web server (whatever
  status code the relay is passing through).
- Open DevTools → Application → Service Workers: `sw.js` should be
  `activated and running` after the first load (production build only —
  dev intentionally has no PWA service worker, see the plan's risk note on
  it coexisting with MSW's).
- Open a book, then DevTools → Network → toggle Offline, reload: the
  previously-opened book should still open and read correctly (IndexedDB
  cache).

**First real-server connection checklist**: see `src/services/calibre/opdsCalibreClient.ts`'s
class comment for exactly what's confirmed vs. assumed about the OPDS route
shapes — the listing route and Basic Auth are confirmed against one real
instance; search and pagination are best-effort. If something doesn't work,
compare the failing `/proxy?url=...` request's target against your server's
actual OPDS routes in the Network tab.
