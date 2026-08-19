import type { ICalibreClient } from './ICalibreClient';
import { httpCalibreClient } from './httpCalibreClient';

/**
 * Single entry point call sites import. There is exactly one implementation;
 * "mock vs real" is a runtime/network concern (MSW interception + configured
 * base URL), never a branch here.
 */
export const calibreClient: ICalibreClient = httpCalibreClient;

/**
 * Exported separately (not part of ICalibreClient) purely for connection
 * wiring — authStore calls `.configure()` when the user saves a working
 * connection. This is config plumbing, not a data-access call site, so it's
 * fine for it to reach past the interface.
 */
export { httpCalibreClient };

export type {
  Book,
  BookDetail,
  BookFormat,
  ConnectionConfig,
  GetBooksParams,
  PaginatedBooks,
  ReadingStatus,
} from './types';
export type { ICalibreClient } from './ICalibreClient';
