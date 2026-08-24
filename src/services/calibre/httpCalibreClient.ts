import axios, { type AxiosAdapter, type AxiosInstance } from 'axios';
import type { CatalogPage, ICalibreClient } from './ICalibreClient';
import type {
  BookDetail,
  BookFormat,
  ConnectionConfig,
  DownloadProgressCallback,
  GetBooksParams,
  PaginatedBooks,
} from './types';

const PAGE_SIZE = 20;

/**
 * Set by main.tsx only when VITE_USE_MOCK_API is on AND MSW's Service
 * Worker failed to register (see mocks/axiosFallbackAdapter.ts for why this
 * exists). Read at request time so it also covers `testConnection`'s
 * throwaway probe instance, created fresh on every call.
 */
let mockAdapterFallback: AxiosAdapter | null = null;
export function setMockAdapterFallback(adapter: AxiosAdapter | null): void {
  mockAdapterFallback = adapter;
}

/**
 * JSON REST client for the `/api/books` shape MSW's fixtures speak. Used in
 * mock mode (VITE_USE_MOCK_API=true) and for any real server that genuinely
 * exposes this REST surface — but real, stock Calibre Web does NOT (see
 * opdsCalibreClient.ts, which real servers use instead). Kept as its own
 * implementation rather than deleted because it's still the correct client
 * for the mock pipeline and for a hypothetical custom REST-fronted server.
 */
class HttpCalibreClient implements ICalibreClient {
  private instance: AxiosInstance;
  private currentConfig: ConnectionConfig | null = null;

  constructor() {
    this.instance = axios.create({ timeout: 15_000 });
    // A request interceptor (not a one-time `defaults.adapter` assignment in
    // configure()) so the fallback is applied at actual request time. main.tsx's
    // MSW-registration attempt and authStore's persisted-config rehydration are
    // two independent async boot sequences with no guaranteed order — a
    // one-time assignment in configure() can run before setMockAdapterFallback
    // does and miss it permanently. Checking at request time removes the race
    // entirely: no request fires until well after both have settled.
    this.instance.interceptors.request.use((requestConfig) => {
      if (mockAdapterFallback) requestConfig.adapter = mockAdapterFallback;
      return requestConfig;
    });
  }

  /** Applies connection config (base URL + credentials) to the shared Axios instance. */
  configure(config: ConnectionConfig): void {
    this.currentConfig = config;
    this.instance.defaults.baseURL = config.serverUrl.replace(/\/+$/, '');
    this.instance.defaults.auth = {
      username: config.username,
      password: config.password,
    };
  }

  getConfig(): ConnectionConfig | null {
    return this.currentConfig;
  }

  async testConnection(config: ConnectionConfig): Promise<boolean> {
    // Use a throwaway instance so a failed test doesn't clobber the
    // currently-configured (possibly working) connection.
    const probe = axios.create({
      baseURL: config.serverUrl.replace(/\/+$/, ''),
      auth: { username: config.username, password: config.password },
      timeout: 8_000,
      adapter: mockAdapterFallback ?? undefined,
    });
    try {
      const res = await probe.get('/api/books', { params: { limit: 1, offset: 0 } });
      return res.status >= 200 && res.status < 300;
    } catch {
      return false;
    }
  }

  async getBooks(params: GetBooksParams): Promise<PaginatedBooks> {
    const offset = Number(params.pageParam ?? 0);
    const res = await this.instance.get<PaginatedBooks>('/api/books', {
      params: {
        limit: PAGE_SIZE,
        offset,
        search: params.search || undefined,
      },
    });
    return res.data;
  }

  /** Mock-mode Explore support — see mocks/fixtures/books.ts::buildCatalogPage. */
  async getCatalog(href?: string): Promise<CatalogPage> {
    const res = await this.instance.get<CatalogPage>('/api/catalog', { params: { href } });
    return res.data;
  }

  async getBookDetail(bookId: string): Promise<BookDetail> {
    const res = await this.instance.get<BookDetail>(`/api/books/${bookId}`);
    return res.data;
  }

  async downloadBook(
    bookId: string,
    format: BookFormat,
    onProgress?: DownloadProgressCallback
  ): Promise<Blob> {
    const res = await this.instance.get<Blob>(
      `/api/books/${bookId}/download/${format}`,
      {
        responseType: 'blob',
        onDownloadProgress: (evt) => {
          if (onProgress && evt.total) {
            onProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        },
      }
    );
    return res.data;
  }

  async fetchAsset(path: string): Promise<Blob> {
    const res = await this.instance.get<Blob>(path, { responseType: 'blob' });
    return res.data;
  }
}

export const httpCalibreClient = new HttpCalibreClient();
