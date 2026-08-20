import type { ICalibreClient } from './ICalibreClient';
import { httpCalibreClient } from './httpCalibreClient';
import { opdsCalibreClient } from './opdsCalibreClient';
import type { ConnectionConfig } from './types';

interface ConfigurableClient extends ICalibreClient {
  configure(config: ConnectionConfig): void;
  getConfig(): ConnectionConfig | null;
}

const useMock = import.meta.env.VITE_USE_MOCK_API === 'true';

/**
 * Selected once, here, based on VITE_USE_MOCK_API — the only place "mock vs
 * real" branches in app code:
 *   - mock mode -> httpCalibreClient, the REST /api/books shape MSW's
 *     fixtures speak.
 *   - a real connection -> opdsCalibreClient, real Calibre Web's actual
 *     OPDS-based integration surface (see that file for what's confirmed
 *     vs assumed about the exact route shapes).
 * Every other call site imports `calibreClient` and neither knows nor cares
 * which is active.
 */
export const calibreClient: ConfigurableClient = useMock ? httpCalibreClient : opdsCalibreClient;

export { httpCalibreClient, opdsCalibreClient };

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
