// Generic, same-origin reverse proxy for Calibre Web's OPDS surface, plus
// static hosting of the built SPA. This exists because real Calibre Web
// isn't CORS-friendly to arbitrary browser origins by default, and — unlike
// this project's earlier dev-only Vite proxy with a build-time fixed target
// — this app is meant to be installed/self-hosted by anyone and pointed at
// THEIR OWN Calibre Web server, chosen at runtime on the Setup screen. A
// fixed-target proxy can't do that; this one forwards to whatever URL the
// browser asks for, with guardrails against it being abused as an open
// relay into the deploying operator's own network:
//   - only http/https targets
//   - only paths under /opds/ (the only surface this app needs)
//   - private/loopback/link-local hostnames are rejected
// Credentials are never stored here — the incoming Authorization header
// (Basic, set client-side from what the user typed on Setup) is forwarded
// to the upstream Calibre Web server and nothing else; nothing is logged.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

const ALLOWED_PATH_PREFIX = '/opds/';

function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '0.0.0.0' || h === '::1') return true;
  if (/^127\./.test(h)) return true;
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^169\.254\./.test(h)) return true; // link-local, incl. cloud metadata endpoints
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

app.get('/proxy', async (req, res) => {
  const raw = req.query.url;
  if (typeof raw !== 'string' || !raw) {
    return res.status(400).json({ error: 'missing url query param' });
  }

  let target;
  try {
    target = new URL(raw);
  } catch {
    return res.status(400).json({ error: 'invalid url' });
  }

  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return res.status(400).json({ error: 'unsupported protocol' });
  }
  if (isBlockedHost(target.hostname)) {
    return res.status(400).json({ error: 'target host not allowed' });
  }
  if (!target.pathname.startsWith(ALLOWED_PATH_PREFIX)) {
    return res.status(400).json({ error: 'only /opds/ paths may be proxied' });
  }

  try {
    const upstream = await fetch(target, {
      headers: req.headers.authorization ? { Authorization: req.headers.authorization } : {},
      redirect: 'follow',
    });

    res.status(upstream.status);
    // Deliberately NOT forwarding www-authenticate: letting that reach the
    // browser makes it pop its own native Basic-Auth dialog on top of our
    // UI, hijacking the app's own "connection failed" handling. A 401 from
    // upstream still reaches the app as a plain status code either way.
    //
    // Also deliberately NOT forwarding content-length: Node's fetch()
    // transparently decompresses gzip/br upstream responses, so the actual
    // byte count piped below can differ from whatever content-length the
    // ORIGINAL (possibly compressed) response declared. Forwarding it
    // anyway caused a declared-vs-actual length mismatch that corrupted the
    // HTTP response framing badly enough to crash the whole process
    // (Node's http client throwing "Parse Error: Data after `Connection:
    // close`" on the receiving end). Omitting it lets Node/Express fall
    // back to chunked transfer-encoding, which needs no declared length.
    const contentType = upstream.headers.get('content-type');
    if (contentType) res.setHeader('content-type', contentType);

    if (upstream.body) {
      Readable.fromWeb(upstream.body).pipe(res);
    } else {
      res.end();
    }
  } catch {
    res.status(502).json({ error: 'upstream request failed' });
  }
});

// Static SPA hosting (production build). In dev, Vite's own server handles
// this instead — see vite.config.ts's server.proxy, which forwards only
// /proxy to this process on its own port.
const distDir = path.join(__dirname, '../dist');
app.use(express.static(distDir));
// SPA fallback via a path-less middleware (not app.get('*', ...)) — Express
// 5's stricter path-to-regexp requires wildcard route patterns to be named
// (e.g. '/*splat'); a bare middleware sidesteps that entirely and matches
// anything not already served as a static file above.
app.use((_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Calibrary server listening on :${PORT}`);
});

// Safety net: this proxy forwards responses from whatever Calibre Web
// server each self-hoster points it at — real-world variety there (odd
// reverse-proxy configs, non-conformant HTTP responses, etc.) means a
// malformed upstream response is a realistic ongoing risk, not a one-off.
// One bad response already crashed this process outright once (a
// declared-vs-actual Content-Length mismatch — see the /proxy handler's
// comment) before that root cause was fixed; this is defense in depth so a
// *different* unforeseen malformed-response edge case degrades to a
// logged error instead of taking the whole server down.
process.on('uncaughtException', (err) => {
  console.error('[server] uncaught exception (continuing):', err);
});
process.on('unhandledRejection', (err) => {
  console.error('[server] unhandled rejection (continuing):', err);
});
