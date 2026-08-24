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

/** A pure navigation entry (a sub-catalog folder — e.g. "By Author", an author's name, a tag) as opposed to a book. */
export interface OpdsNavigationLink {
  title: string;
  /** Absolute URL. */
  href: string;
}

export interface ParsedOpdsPage {
  items: BookDetail[];
  /** Absolute URL of the next page, or null if this is the last page. */
  nextHref: string | null;
  /**
   * Every entry in this feed that did NOT parse into a book (no usable
   * acquisition link) but did carry its own atom+xml catalog link — i.e.
   * every navigation/folder entry. Populated for any feed, not just the
   * root, so drilling into e.g. "By Author" and getting back a list of
   * author names works the same way — see ExplorePage/getCatalog.
   */
  navigation: OpdsNavigationLink[];
}

/**
 * Picks the best candidate out of a navigation list to auto-descend into
 * when a feed parsed to zero book items — preferring one that looks like
 * "all/recent books" by title. "Recently added Books" (Calibre Web's actual
 * title, confirmed live) is why 'recent' comes before 'new' — 'new' alone
 * wouldn't match that title. Used by opdsCalibreClient.getBooks so the main
 * library view can silently skip past the OPDS root's navigation-only feed
 * straight to actual books.
 */
export function pickPreferredNavigationLink(navigation: OpdsNavigationLink[]): string | null {
  const preferredKeywords = ['recent', 'new', 'alphabetical', 'hot', 'discover', 'unread'];
  for (const keyword of preferredKeywords) {
    const match = navigation.find((c) => c.title.toLowerCase().includes(keyword));
    if (match) return match.href;
  }
  return navigation[0]?.href ?? null;
}

export function parseOpdsFeed(xmlText: string, feedUrl: string): ParsedOpdsPage {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error('Failed to parse OPDS feed as XML — check the server response.');
  }

  const entries = allChildren(doc.documentElement, 'entry');
  const items: BookDetail[] = [];
  const navigation: OpdsNavigationLink[] = [];

  for (const entry of entries) {
    // Each parsed entry is BookDetail-shaped (superset of Book) so the same
    // parser feeds both the list view and the single-entry lookup used by
    // getBookDetail's best-effort fallback.
    const book = parseEntry(entry, feedUrl);
    if (book) {
      items.push(book);
      continue;
    }
    // No usable acquisition link — treat as a navigation/folder entry if it
    // carries its own atom+xml catalog link (confirmed live: Calibre Web's
    // nav entries don't set `kind=acquisition` on this link, only
    // `profile=opds-catalog`, so match loosely on the mime type alone).
    const navLink = allChildren(entry, 'link').find((l) =>
      (l.getAttribute('type') ?? '').includes('atom+xml')
    );
    const href = navLink?.getAttribute('href');
    if (href) {
      const title = text(firstChild(entry, 'title'));
      navigation.push({ title: title || 'Untitled', href: resolveHref(href, feedUrl) });
    }
  }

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

  return { items, nextHref, navigation };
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

  // Prefer the thumbnail link over the full-size cover: BookCard only ever
  // renders this in a small grid slot, so fetching/caching the (much
  // smaller) thumbnail is a straight win for library load speed — see the
  // perf pass in opdsCalibreClient's class comment. Falls back to the
  // full-size image link if the server didn't provide a thumbnail.
  let coverUrl = '';
  for (const link of links) {
    const rel = link.getAttribute('rel') ?? '';
    if (rel.includes('opds-spec.org/image') && rel.includes('thumbnail')) {
      coverUrl = resolveHref(link.getAttribute('href') ?? '', feedUrl);
      break;
    }
  }
  if (!coverUrl) {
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

  // Atom <category label="..." term="..."/> — Calibre Web emits one per tag.
  // Prefer the human-readable `label`, fall back to `term` (the raw slug)
  // when a server omits label.
  const tags = allChildren(entry, 'category')
    .map((c) => c.getAttribute('label') || c.getAttribute('term') || '')
    .filter(Boolean);

  return {
    id: bookId,
    title: text(firstChild(entry, 'title')) || 'Untitled',
    authors: authors.length ? authors : ['Unknown'],
    coverUrl,
    formats: [...new Set(formats)],
    downloadUrls,
    synopsis,
    tags: tags.length ? tags : undefined,
    sizeBytes: Object.keys(sizeBytes).length ? sizeBytes : undefined,
    // OPDS doesn't carry Calibre Web's "reading progress" concept at all —
    // this app derives it locally from reading-progress records instead
    // (see readingStatusService.decorateWithReadingStatus, applied in
    // useCalibreAPI's hooks) — 'unread' here is just the pre-decoration
    // default for a book with no local progress yet.
    readingStatus: 'unread',
  };
}
