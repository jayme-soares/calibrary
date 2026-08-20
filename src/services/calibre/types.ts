/**
 * Shared Calibre Web API types.
 *
 * Two ICalibreClient implementations exist behind this shared shape:
 *  - httpCalibreClient: a JSON REST client (used for mock mode — MSW
 *    fixtures — and any server that genuinely exposes a REST /api/books).
 *  - opdsCalibreClient: speaks real Calibre Web's actual integration
 *    surface (OPDS Atom/XML catalog + Basic Auth), used for real servers.
 *    See its file for what's confirmed vs assumed about the OPDS shape.
 *
 * Pagination is cursor-based (`nextPageParam`) rather than offset-math
 * because OPDS feeds paginate via an opaque `<link rel="next">` href, not a
 * numeric offset the client can compute itself — httpCalibreClient still
 * uses a plain numeric offset *as* that opaque cursor, so both
 * implementations fit the same contract.
 */

export type BookFormat = 'epub' | 'pdf';

export type ReadingStatus = 'unread' | 'reading' | 'read';

export interface Book {
  id: string;
  title: string;
  authors: string[];
  series?: string;
  seriesIndex?: number;
  rating?: number; // 0-5
  /** data: URI (mock), or a path/URL that requires authenticated fetch — see useAuthenticatedImageUrl. */
  coverUrl: string;
  formats: BookFormat[];
  /**
   * Real per-format download URLs, when the source client can provide them
   * (opdsCalibreClient populates these from each entry's actual acquisition
   * link — Calibre Web's real download paths aren't guessable/constructible
   * from just the book id and format, confirmed live: a guessed path 404'd).
   * Absent for mock-mode Books, which don't need it (httpCalibreClient
   * constructs its own REST download URL from bookId+format directly).
   */
  downloadUrls?: Partial<Record<BookFormat, string>>;
  tags?: string[];
  readingStatus: ReadingStatus;
}

export interface BookDetail extends Book {
  synopsis?: string;
  publishedDate?: string;
  language?: string;
  sizeBytes?: Partial<Record<BookFormat, number>>;
}

export interface PaginatedBooks {
  items: Book[];
  /** Opaque cursor for the next page, or null when there is no more data. */
  nextPageParam: string | number | null;
}

export interface GetBooksParams {
  /** 0/undefined for the first page; otherwise the previous page's nextPageParam. */
  pageParam?: string | number;
  search?: string;
}

export interface ConnectionConfig {
  serverUrl: string;
  username: string;
  password: string;
}

export type DownloadProgressCallback = (percent: number) => void;
