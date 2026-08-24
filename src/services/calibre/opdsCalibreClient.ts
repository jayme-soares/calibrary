import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import type { ICalibreClient } from './ICalibreClient';
import type {
  BookDetail,
  BookFormat,
  ConnectionConfig,
  DownloadProgressCallback,
  GetBooksParams,
  PaginatedBooks,
} from './types';
import { pickPreferredNavigationLink, parseOpdsFeed } from './opdsParser';
import type { CatalogPage } from './ICalibreClient';

/**
 * Speaks real Calibre Web's actual integration surface: the OPDS Atom
 * catalog, over HTTP Basic Auth. Confirmed against a real instance
 * (books.jaymesoares.tech) before writing this:
 *   - `/opds/` (root) returns 401 with `WWW-Authenticate: Basic` → Basic
 *     Auth works, and this exact path is guaranteed to exist (it's the
 *     OPDS spec's mandatory catalog entry point — third-party OPDS clients
 *     like Calibre Companion/Moon Reader, confirmed working against this
 *     same server, start here too)
 *   - `/api/books` does NOT exist (identical 308 behavior to a deliberately
 *     fake path) → the REST shape httpCalibreClient/the original spec
 *     assumed is wrong for real Calibre Web
 *
 * NOT independently confirmed (no credentials were used to check further —
 * see the comments on each method): whether the root feed contains book
 * entries directly or only navigation links to sub-catalogs (handled
 * either way — see getBooks), the search route, and whether a single-book
 * lookup route exists at all. If your server's paths differ, the fix is
 * localized to this file — compare against the Network tab when testing
 * live.
 *
 * On the web, every request routes through this app's own same-origin
 * `/proxy` relay (server/index.mjs) rather than calling the configured
 * server directly — real Calibre Web isn't CORS-friendly to arbitrary
 * browser origins, and since this app is meant to be self-hosted by anyone
 * pointing at their own server (chosen at runtime, not baked in at build
 * time), the fix has to be a generic relay, not a fixed per-deployment
 * proxy target. On native Android, CapacitorHttp (see capacitor.config.ts)
 * routes requests through native networking instead of the WebView, which
 * bypasses CORS entirely — so proxied() calls the real server directly
 * there instead (there's no bundled server/index.mjs on-device to relay
 * through anyway). See proxied() below.
 */
class OpdsCalibreClient implements ICalibreClient {
  private currentConfig: ConnectionConfig | null = null;

  configure(config: ConnectionConfig): void {
    this.currentConfig = config;
  }

  getConfig(): ConnectionConfig | null {
    return this.currentConfig;
  }

  /**
   * Wraps an absolute real-server URL for the same-origin /proxy relay —
   * except on native Android, where CapacitorHttp already bypasses CORS at
   * the native layer and there's no on-device /proxy to relay through, so
   * the real URL is used as-is.
   */
  private proxied(realUrl: string): string {
    if (Capacitor.isNativePlatform()) return realUrl;
    return `/proxy?url=${encodeURIComponent(realUrl)}`;
  }

  /**
   * Strips trailing slashes and a trailing `/opds` segment from whatever
   * was typed as Server URL — this class appends `/opds/...` itself, so
   * without this a URL the user copied from testing `/opds/` directly
   * (e.g. to isolate an auth issue, per the app's own troubleshooting
   * advice) would double up into `.../opds/opds/`, which doesn't exist.
   * Tolerates both `https://host` and `https://host/opds` as input.
   */
  private baseUrl(config: ConnectionConfig): string {
    return config.serverUrl.replace(/\/+$/, '').replace(/\/opds$/i, '');
  }

  private authFor(config: ConnectionConfig) {
    return { username: config.username, password: config.password };
  }

  async testConnection(config: ConnectionConfig): Promise<boolean> {
    const base = this.baseUrl(config);
    try {
      const res = await axios.get(this.proxied(`${base}/opds/`), {
        auth: this.authFor(config),
        timeout: 8_000,
        responseType: 'text',
      });
      return res.status >= 200 && res.status < 300;
    } catch {
      return false;
    }
  }

  private async fetchFeed(realFeedUrl: string, config: ConnectionConfig): Promise<string> {
    const res = await axios.get<string>(this.proxied(realFeedUrl), {
      auth: this.authFor(config),
      responseType: 'text',
    });
    return res.data;
  }

  async getBooks(params: GetBooksParams): Promise<PaginatedBooks> {
    if (!this.currentConfig) throw new Error('opdsCalibreClient: not configured');
    const config = this.currentConfig;
    const base = this.baseUrl(config);

    // pageParam, when present, is always an absolute real-server URL — the
    // `nextHref` a previous parseOpdsFeed call resolved from <link rel="next">.
    if (typeof params.pageParam === 'string') {
      const xml = await this.fetchFeed(params.pageParam, config);
      const { items, nextHref } = parseOpdsFeed(xml, params.pageParam);
      return { items, nextPageParam: nextHref };
    }

    if (params.search) {
      // Best guess at Calibre Web's OPDS search route (path-segment query,
      // per its OpenSearch descriptor convention) — unverified live, see
      // class-level comment.
      const searchUrl = `${base}/opds/search/${encodeURIComponent(params.search)}`;
      const xml = await this.fetchFeed(searchUrl, config);
      const { items, nextHref } = parseOpdsFeed(xml, searchUrl);
      return { items, nextPageParam: nextHref };
    }

    // First page, no search: start at the confirmed-real catalog root. Some
    // Calibre Web configs put book entries directly in the root feed; most
    // put only navigation links there (Newest/Hot/Discover/...) — if the
    // root parses to zero items, find and follow the best acquisition
    // sub-catalog link instead (see pickPreferredNavigationLink).
    const rootUrl = `${base}/opds/`;
    const rootXml = await this.fetchFeed(rootUrl, config);
    const rootParsed = parseOpdsFeed(rootXml, rootUrl);
    if (rootParsed.items.length > 0) {
      return { items: rootParsed.items, nextPageParam: rootParsed.nextHref };
    }

    const acquisitionUrl = pickPreferredNavigationLink(rootParsed.navigation);
    if (!acquisitionUrl) {
      throw new Error(
        'Could not find a book catalog in your Calibre Web OPDS root feed — see opdsParser.ts / opdsCalibreClient.ts.'
      );
    }
    const xml = await this.fetchFeed(acquisitionUrl, config);
    const { items, nextHref } = parseOpdsFeed(xml, acquisitionUrl);
    return { items, nextPageParam: nextHref };
  }

  /**
   * Powers the "Explore" screen (browse by Author/Series/Category/...):
   * fetches a feed (root `/opds/` when `href` is omitted, otherwise any
   * absolute catalog URL previously surfaced via a CatalogPage's
   * `navigation` list) and returns it split into navigation folders vs.
   * actual books — unlike getBooks, this does NOT auto-descend past a
   * navigation-only feed, since the whole point here is to let the user
   * walk the real catalog structure themselves.
   */
  async getCatalog(href?: string): Promise<CatalogPage> {
    if (!this.currentConfig) throw new Error('opdsCalibreClient: not configured');
    const feedUrl = href ?? `${this.baseUrl(this.currentConfig)}/opds/`;
    const xml = await this.fetchFeed(feedUrl, this.currentConfig);
    const { items, nextHref, navigation } = parseOpdsFeed(xml, feedUrl);
    return {
      navigation,
      books: items.length > 0 ? { items, nextPageParam: nextHref } : null,
    };
  }

  /**
   * Best-effort only: real Calibre Web has no confirmed standalone
   * "get one book" JSON/Atom endpoint. This is a fallback for when a reader
   * URL is opened directly without the Book already available via router
   * state (see ReaderPage/BookCard, which is the primary, reliable path).
   * Rejecting here is expected and handled — the reader still works with
   * router-state data, just without this filling in title/author for a bare
   * deep link.
   */
  async getBookDetail(bookId: string): Promise<BookDetail> {
    throw new Error(
      `getBookDetail(${bookId}): no confirmed single-book OPDS endpoint — open this book from the library grid instead of a direct link.`
    );
  }

  async downloadBook(
    bookId: string,
    format: BookFormat,
    onProgress?: DownloadProgressCallback,
    knownDownloadUrl?: string
  ): Promise<Blob> {
    if (!this.currentConfig) throw new Error('opdsCalibreClient: not configured');
    // MUST use the real acquisition href from the feed when available —
    // confirmed live that a path reconstructed from just id+format (the
    // fallback below) 404s. The fallback only fires for a bare deep link
    // where Book.downloadUrls was never available (see ReaderPage) and is
    // a best-effort guess, not a verified path.
    const realUrl =
      knownDownloadUrl ??
      `${this.baseUrl(this.currentConfig)}/opds/download/${bookId}/${format}/download`;

    const res = await axios.get<Blob>(this.proxied(realUrl), {
      auth: this.authFor(this.currentConfig),
      responseType: 'blob',
      onDownloadProgress: (evt) => {
        if (onProgress && evt.total) onProgress(Math.round((evt.loaded / evt.total) * 100));
      },
    });
    return res.data;
  }

  async fetchAsset(path: string): Promise<Blob> {
    if (!this.currentConfig) throw new Error('opdsCalibreClient: not configured');
    // `path` is already an absolute real-server URL (resolved by
    // opdsParser during feed parsing, e.g. the cover link's href).
    const res = await axios.get<Blob>(this.proxied(path), {
      auth: this.authFor(this.currentConfig),
      responseType: 'blob',
    });
    return res.data;
  }
}

export const opdsCalibreClient = new OpdsCalibreClient();
