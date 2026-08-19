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
 * interface, never on httpCalibreClient directly, and never branches on
 * "mock vs real" — that distinction lives entirely in configuration
 * (VITE_USE_MOCK_API + whether MSW is registered) and never in app code.
 */
export interface ICalibreClient {
  testConnection(config: ConnectionConfig): Promise<boolean>;
  getBooks(params: GetBooksParams): Promise<PaginatedBooks>;
  getBookDetail(bookId: string): Promise<BookDetail>;
  downloadBook(
    bookId: string,
    format: BookFormat,
    onProgress?: DownloadProgressCallback
  ): Promise<Blob>;
  getCoverUrl(bookId: string): string;
}
