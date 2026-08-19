import axios, { type AxiosAdapter, type AxiosInstance } from 'axios';
import type { ICalibreClient } from './ICalibreClient';
import type {
  BookDetail,
  BookFormat,
  ConnectionConfig,
  DownloadProgressCallback,
  GetBooksParams,
  PaginatedBooks,
} from './types';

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
 * The ONLY ICalibreClient implementation. Whether traffic is "mocked" or
 * "real" is decided entirely outside this file:
 *   - dev, VITE_USE_MOCK_API=true -> MSW intercepts these exact requests
 *     and returns fixture data (see src/mocks/handlers.ts).
 *   - pointed at a real Calibre Web instance -> configure() is called with
 *     the real serverUrl/credentials and MSW is not registered, so requests
 *     go over the network unmodified.
 *
 * Call sites (hooks/pages) never know or care which mode is active.
 *
 * NOTE: the exact cover-image path (`/api/books/{id}/cover`) is not spelled
 * out in the API spec we were given beyond "metadata includes cover" — this
 * is a reasonable placeholder convention to confirm against the real Calibre
 * Web instance when it's available (see plan's CORS/real-server risk note).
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
    const res = await this.instance.get<PaginatedBooks>('/api/books', {
      params: {
        limit: params.limit,
        offset: params.offset,
        search: params.search || undefined,
        sort: params.sort || undefined,
      },
    });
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

  /**
   * NOTE: this returns a plain URL for use in an <img src>, which means it
   * cannot carry the basic-auth header set on `this.instance`. Against a
   * real server that requires auth on cover requests, this will need to
   * switch to fetching the image via `this.instance` and rendering it as an
   * object URL instead (same pattern as downloadBook). Left as a plain URL
   * for now since MSW's mock cover fixtures don't require auth.
   */
  getCoverUrl(bookId: string): string {
    const base = this.instance.defaults.baseURL ?? '';
    return `${base}/api/books/${bookId}/cover`;
  }
}

export const httpCalibreClient = new HttpCalibreClient();
