import { http, HttpResponse, delay } from 'msw';
import { FIXTURE_BOOKS, getFixtureBookDetail, buildCatalogPage } from './fixtures/books';
import { generateMockEpub } from './fixtures/generateEpub';
import { generateMockPdf } from './fixtures/generatePdf';
import type { PaginatedBooks } from '../services/calibre/types';

/**
 * Handlers mirror the real Calibre Web endpoints exactly (same paths/query
 * params documented in the plan), so pointing httpCalibreClient at a real
 * server later requires zero call-site changes — only disabling MSW.
 */

// Small artificial latency so loading states are actually visible/testable.
async function simulateLatency() {
  await delay(200 + Math.random() * 300);
}

export const handlers = [
  // Any base URL works in mock mode since httpCalibreClient's baseURL is
  // whatever the user typed on the Setup screen — match by path only.
  http.get('*/api/books', async ({ request }) => {
    await simulateLatency();
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();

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
    return HttpResponse.json(body);
  }),

  http.get('*/api/catalog', async ({ request }) => {
    await simulateLatency();
    const url = new URL(request.url);
    const href = url.searchParams.get('href') ?? undefined;
    return HttpResponse.json(buildCatalogPage(href));
  }),

  http.get('*/api/books/:id/cover', async ({ params }) => {
    const detail = getFixtureBookDetail(String(params.id));
    if (!detail) return new HttpResponse(null, { status: 404 });
    // coverUrl is already a data: URI SVG — redirect the browser to it.
    return HttpResponse.redirect(detail.coverUrl, 302);
  }),

  http.get('*/api/books/:id/download/:format', async ({ params }) => {
    await simulateLatency();
    const detail = getFixtureBookDetail(String(params.id));
    if (!detail) return new HttpResponse(null, { status: 404 });
    const format = String(params.format);
    const author = detail.authors[0] ?? 'Unknown';

    if (format === 'epub') {
      const blob = await generateMockEpub(detail.title, author);
      return new HttpResponse(blob, {
        headers: { 'Content-Type': 'application/epub+zip' },
      });
    }
    if (format === 'pdf') {
      const blob = await generateMockPdf(detail.title, author);
      return new HttpResponse(blob, { headers: { 'Content-Type': 'application/pdf' } });
    }
    return new HttpResponse(null, { status: 415 });
  }),

  // Book detail must come after /cover and /download so those more-specific
  // paths aren't swallowed by this catch-all :id route.
  http.get('*/api/books/:id', async ({ params }) => {
    await simulateLatency();
    const detail = getFixtureBookDetail(String(params.id));
    if (!detail) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json(detail);
  }),
];
