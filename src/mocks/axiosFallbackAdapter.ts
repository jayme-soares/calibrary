import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { AxiosHeaders } from 'axios';
import { FIXTURE_BOOKS, getFixtureBookDetail, buildCatalogPage } from './fixtures/books';
import { generateMockEpub } from './fixtures/generateEpub';
import { generateMockPdf } from './fixtures/generatePdf';
import type { PaginatedBooks } from '../services/calibre/types';

/**
 * Fallback for environments where MSW's browser Service Worker can't
 * register (some sandboxed/embedded preview iframes, restrictive webviews,
 * insecure contexts). MSW (network-layer interception) remains the primary
 * mock strategy — see mocks/handlers.ts — because it exercises real
 * fetch/XHR against the exact URLs a real server would see. This adapter is
 * a same-logic, same-fixtures fallback wired directly into Axios's
 * `adapter` option only when SW registration has already failed, so the
 * app (and this dev environment) isn't left unusable.
 *
 * Deliberately duplicates only routing, not fixture data — both this file
 * and mocks/handlers.ts read from the same fixtures/ modules, so responses
 * stay identical regardless of which interception path is active.
 */
function ok(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config,
    request: {},
  };
}

function notFound(config: InternalAxiosRequestConfig): AxiosResponse {
  return {
    data: null,
    status: 404,
    statusText: 'Not Found',
    headers: new AxiosHeaders(),
    config,
    request: {},
  };
}

export const mockAxiosAdapter: AxiosAdapter = async (config) => {
  const path = (config.url ?? '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  const segments = path.split('/').filter(Boolean); // e.g. ["api", "books", "12", "download", "epub"]

  // GET /api/books
  if (segments.length === 2 && segments[0] === 'api' && segments[1] === 'books') {
    const params = config.params ?? {};
    const limit = Number(params.limit ?? 20);
    const offset = Number(params.offset ?? 0);
    const search = String(params.search ?? '').trim().toLowerCase();

    let items = FIXTURE_BOOKS;
    if (search) {
      items = items.filter(
        (b) =>
          b.title.toLowerCase().includes(search) ||
          b.authors.some((a) => a.toLowerCase().includes(search)) ||
          b.series?.toLowerCase().includes(search)
      );
    }
    const page = items.slice(offset, offset + limit);
    const nextOffset = offset + page.length;
    const body: PaginatedBooks = {
      items: page,
      nextPageParam: nextOffset < items.length ? nextOffset : null,
    };
    return ok(config, body);
  }

  // GET /api/catalog
  if (segments.length === 2 && segments[0] === 'api' && segments[1] === 'catalog') {
    const href = config.params?.href as string | undefined;
    return ok(config, buildCatalogPage(href));
  }

  // GET /api/books/:id
  if (segments.length === 3 && segments[0] === 'api' && segments[1] === 'books') {
    const detail = getFixtureBookDetail(segments[2]);
    return detail ? ok(config, detail) : notFound(config);
  }

  // GET /api/books/:id/download/:format
  if (
    segments.length === 5 &&
    segments[0] === 'api' &&
    segments[1] === 'books' &&
    segments[3] === 'download'
  ) {
    const detail = getFixtureBookDetail(segments[2]);
    if (!detail) return notFound(config);
    const author = detail.authors[0] ?? 'Unknown';
    const format = segments[4];
    const blob =
      format === 'epub'
        ? await generateMockEpub(detail.title, author)
        : await generateMockPdf(detail.title, author);
    return ok(config, blob);
  }

  return notFound(config);
};
