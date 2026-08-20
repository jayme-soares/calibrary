import type {
  BookDetail,
  BookFormat,
  ConnectionConfig,
  DownloadProgressCallback,
  GetBooksParams,
  PaginatedBooks,
} from './types';

/**
 * The swappable contract. Every call site (hooks, pages) depends on this
 * interface, never on a concrete client directly, and never branches on
 * "mock vs real" — that distinction lives entirely in configuration
 * (VITE_USE_MOCK_API) and is resolved once in services/calibre/index.ts.
 */
export interface ICalibreClient {
  testConnection(config: ConnectionConfig): Promise<boolean>;
  getBooks(params: GetBooksParams): Promise<PaginatedBooks>;
  /**
   * Best-effort single-book lookup, used only as a fallback when a reader
   * URL is opened directly (deep link, history) without the Book object
   * already in hand via router state from the library grid — see
   * ReaderPage. Real Calibre Web has no standalone "get book by id" JSON
   * endpoint, so opdsCalibreClient's implementation is necessarily weaker
   * than httpCalibreClient's; call sites must tolerate it rejecting.
   */
  getBookDetail(bookId: string): Promise<BookDetail>;
  /**
   * `knownDownloadUrl`, when provided (from Book.downloadUrls — see
   * ReaderPage), is the real acquisition-link URL from the OPDS feed and
   * MUST be used verbatim by opdsCalibreClient: confirmed live that a
   * download path reconstructed from just bookId+format 404s. Optional and
   * ignored by httpCalibreClient, which always has a constructible REST
   * download URL.
   */
  downloadBook(
    bookId: string,
    format: BookFormat,
    onProgress?: DownloadProgressCallback,
    knownDownloadUrl?: string
  ): Promise<Blob>;
  /**
   * Fetches an authenticated asset (currently: cover images) as a Blob.
   * `path` is whatever Book.coverUrl contains — a data: URI needs no fetch
   * (handled by the caller, see useAuthenticatedImageUrl), anything else is
   * assumed to require this client's configured auth.
   */
  fetchAsset(path: string): Promise<Blob>;
}
