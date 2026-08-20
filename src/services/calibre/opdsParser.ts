import type { BookDetail, BookFormat } from './types';

/**
 * Parses a Calibre Web OPDS (Atom) catalog feed into our Book shape.
 *
 * Confirmed live (books.jaymesoares.tech, running calibre-web-automated):
 *   - The root `/opds/` feed is navigation-only (no direct book entries),
 *     with a fixed set of sub-catalog entries (Alphabetical Books, Hot,
 *     Rated, "Recently added Books" -> /opds/new, Discover, ...), each
 *     `<link type="application/atom+xml;profile=opds-catalog">` with NO
 *     `kind=` parameter — see findAcquisitionCatalogLink's note on why
 *     that mattered.
 *   - Search: `<link rel="search" href="/opds/search/{searchTerms}">`
 *     (OpenSearch URL template), matching opdsCalibreClient's guess.
 * Not yet confirmed: the actual book-entry shape (acquisition links per
 * format, cover image link, pagination `next` link) inside a sub-catalog
 * like `/opds/new` — this file's entry-parsing still follows the OPDS spec
 * and stock Calibre Web's known conventions for that part specifically. If
 * your server's book entries shape anything differently, the fix is
 * localized to `parseEntry` below; open DevTools → Network on the
 * `/opds/new` (or whichever sub-catalog) request and compare its raw XML.
 */

const MIME_TO_FORMAT: Record<string, BookFormat> = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
};

function text(el: Element | null | undefined): string {
  return el?.textContent?.trim() ?? '';
}

function firstChild(parent: Element, tag: string): Element | null {
  return parent.getElementsByTagName(tag)[0] ?? null;
}

function allChildren(parent: Element, tag: string): Element[] {
  return Array.from(parent.getElementsByTagName(tag));
}

/** Resolves a possibly-relative OPDS href against the feed's own URL. */
function resolveHref(href: string, feedUrl: string): string {
  try {
    return new URL(href, feedUrl).toString();
  } catch {
    return href;
  }
}

export interface ParsedOpdsPage {
  items: BookDetail[];
  /** Absolute URL of the next page, or null if this is the last page. */
  nextHref: string | null;
}

/**
 * The OPDS catalog root (`/opds/`) is a *navigation* feed in most Calibre
 * Web configurations (confirmed live, including calibre-web-automated) —
 * its entries link to sub-catalogs (Newest, Hot, Discover, by Author, ...),
 * not book entries directly. This finds the best candidate sub-catalog
 * that likely contains actual book entries, preferring one that looks like
 * "all/recent books" by title.
 *
 * NOTE: earlier this required the link's `type` attribute to contain
 * `kind=acquisition` per the OPDS spec's own convention for distinguishing
 * navigation vs. acquisition feeds — but confirmed live, Calibre Web
 * (calibre-web-automated) doesn't set `kind=` on its per-entry navigation
 * links at all, only `profile=opds-catalog`. So this just takes any
 * same-catalog atom+xml link and ranks by title instead — looser, but
 * matches what's actually on the wire.
 *
 * Used when a direct parseOpdsFeed(root) comes back with zero items — see
 * opdsCalibreClient.getBooks.
 */
export function findAcquisitionCatalogLink(xmlText: string, feedUrl: string): string | null {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const entries = allChildren(doc.documentElement, 'entry');

  const candidates: { href: string; title: string }[] = [];
  for (const entry of entries) {
    const link = allChildren(entry, 'link').find((l) =>
      (l.getAttribute('type') ?? '').includes('atom+xml')
    );
    const href = link?.getAttribute('href');
    if (href) candidates.push({ href, title: text(firstChild(entry, 'title')).toLowerCase() });
  }

  // "Recently added Books" (Calibre Web's actual title, confirmed live) is
  // why 'recent' comes before 'new' — 'new' alone wouldn't match that title.
  const preferredKeywords = ['recent', 'new', 'alphabetical', 'hot', 'discover', 'unread'];
  for (const keyword of preferredKeywords) {
    const match = candidates.find((c) => c.title.includes(keyword));
    if (match) return resolveHref(match.href, feedUrl);
  }

  return candidates[0] ? resolveHref(candidates[0].href, feedUrl) : null;
}

export function parseOpdsFeed(xmlText: string, feedUrl: string): ParsedOpdsPage {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('Failed to parse OPDS feed as XML — check the server response.');
  }

  const entries = allChildren(doc.documentElement, 'entry');
  // Each parsed entry is BookDetail-shaped (superset of Book) so the same
  // parser feeds both the list view and the single-entry lookup used by
  // getBookDetail's best-effort fallback.
  const items: BookDetail[] = entries
    .map((entry) => parseEntry(entry, feedUrl))
    .filter((b): b is BookDetail => b !== null);

  // rel="next" lives on the <feed> root, not inside an <entry>. Root-level
  // <link> elements are direct children of the top <feed>; filtering to
  // depth-1 avoids accidentally matching a per-entry link with the same rel.
  let nextHref: string | null = null;
  for (const link of allChildren(doc.documentElement, 'link')) {
    if (link.parentElement === doc.documentElement && link.getAttribute('rel') === 'next') {
      const href = link.getAttribute('href');
      if (href) nextHref = resolveHref(href, feedUrl);
      break;
    }
  }

  return { items, nextHref };
}

function parseEntry(entry: Element, feedUrl: string): BookDetail | null {
  const links = allChildren(entry, 'link');

  const formats: BookFormat[] = [];
  let bookId: string | null = null;
  const sizeBytes: Partial<Record<BookFormat, number>> = {};
  // The real per-format download href, verbatim from the feed — confirmed
  // live that guessing/constructing this path (id+format alone) doesn't
  // work, so it's captured here and used as-is by downloadBook rather than
  // rebuilt from parts.
  const downloadUrls: Partial<Record<BookFormat, string>> = {};

  for (const link of links) {
    const rel = link.getAttribute('rel') ?? '';
    const type = link.getAttribute('type') ?? '';
    const href = link.getAttribute('href') ?? '';
    if (!rel.includes('acquisition')) continue;

    const format = MIME_TO_FORMAT[type];
    if (!format) continue; // e.g. a cover-in-acquisition-clothing link, or an unsupported format

    formats.push(format);
    downloadUrls[format] = resolveHref(href, feedUrl);
    const idMatch = href.match(/\/download\/([^/]+)\//);
    if (idMatch && !bookId) bookId = idMatch[1];
    const length = link.getAttribute('length');
    if (length) sizeBytes[format] = Number(length);
  }

  if (!bookId || formats.length === 0) {
    // No usable acquisition link — nothing we can open or download; skip
    // rather than surface a broken card.
    return null;
  }

  let coverUrl = '';
  for (const link of links) {
    const rel = link.getAttribute('rel') ?? '';
    if (rel.includes('opds-spec.org/image') && !rel.includes('thumbnail')) {
      coverUrl = resolveHref(link.getAttribute('href') ?? '', feedUrl);
      break;
    }
  }
  if (!coverUrl) {
    // Fall back to a thumbnail link if no full-size image link was present.
    for (const link of links) {
      const rel = link.getAttribute('rel') ?? '';
      if (rel.includes('opds-spec.org/image')) {
        coverUrl = resolveHref(link.getAttribute('href') ?? '', feedUrl);
        break;
      }
    }
  }

  const authors = allChildren(entry, 'author')
    .map((a) => text(firstChild(a, 'name')))
    .filter(Boolean);

  const synopsis =
    text(firstChild(entry, 'summary')) || text(firstChild(entry, 'content')) || undefined;

  return {
    id: bookId,
    title: text(firstChild(entry, 'title')) || 'Untitled',
    authors: authors.length ? authors : ['Unknown'],
    coverUrl,
    formats: [...new Set(formats)],
    downloadUrls,
    synopsis,
    sizeBytes: Object.keys(sizeBytes).length ? sizeBytes : undefined,
    // OPDS doesn't carry Calibre Web's "reading progress" concept at all —
    // that's this app's own construct, tracked locally (see readerStore/
    // progressService), not derivable from the catalog feed.
    readingStatus: 'unread',
  };
}
