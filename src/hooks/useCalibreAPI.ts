import { useEffect } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { calibreClient, type ConnectionConfig } from '../services/calibre';
import { decorateWithReadingStatus } from '../services/reader/readingStatusService';
import { getCachedFirstPage, setCachedFirstPage } from '../services/storage/libraryCacheService';

export function useTestConnection() {
  return useMutation({
    mutationFn: (config: ConnectionConfig) => calibreClient.testConnection(config),
  });
}

export function useBooksInfinite(search: string) {
  const queryClient = useQueryClient();
  const queryKey = ['books', search];

  // Hydrate from the last-seen first page (IndexedDB, see
  // libraryCacheService) so the grid can render instantly on mount instead
  // of a loading skeleton every time — the real query below still runs and
  // replaces this once it resolves. Only applied if the query doesn't
  // already have (fresher, real) data, so a network response that already
  // landed is never clobbered by a stale cache read.
  useEffect(() => {
    let cancelled = false;
    void getCachedFirstPage(search).then((cached) => {
      if (cancelled || !cached) return;
      if (queryClient.getQueryData(queryKey)) return;
      queryClient.setQueryData(queryKey, { pages: [cached], pageParams: [undefined] });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) => {
      const page = await calibreClient.getBooks({ pageParam, search });
      // Real Calibre Web's OPDS feed doesn't carry reading status at all —
      // this app derives it from locally-tracked progress instead. See
      // readingStatusService.
      const items = await decorateWithReadingStatus(page.items);
      return { items, nextPageParam: page.nextPageParam };
    },
    // undefined (not 0) so httpCalibreClient's `?? 0` and opdsCalibreClient's
    // "no cursor yet -> use the root feed URL" both see "first page" cleanly.
    initialPageParam: undefined as string | number | undefined,
    getNextPageParam: (lastPage) => lastPage.nextPageParam ?? undefined,
  });

  // Persist the freshest first page for next time this search is opened.
  useEffect(() => {
    const firstPage = query.data?.pages[0];
    if (firstPage) void setCachedFirstPage(search, firstPage);
  }, [query.data?.pages, search]);

  return query;
}

export function useBookDetail(bookId: string | undefined) {
  return useQuery({
    queryKey: ['book', bookId],
    queryFn: async () => {
      const detail = await calibreClient.getBookDetail(bookId as string);
      const [decorated] = await decorateWithReadingStatus([detail]);
      return decorated;
    },
    enabled: !!bookId,
    retry: false, // opdsCalibreClient's lookup is best-effort; don't hammer it on failure
  });
}

/**
 * Powers ExplorePage: `href` is the current browse level (undefined = top,
 * e.g. Authors/Series/Categories; otherwise a href from a previous level's
 * `navigation` list). Paginates within the "books" leaf of a level the same
 * way useBooksInfinite paginates the main library — a page's
 * `books.nextPageParam`, when present, is fed back in as the next
 * `pageParam` for getCatalog.
 */
export function useCatalogInfinite(href: string | undefined) {
  return useInfiniteQuery({
    queryKey: ['catalog', href],
    queryFn: async ({ pageParam }) => {
      const page = await calibreClient.getCatalog(pageParam);
      const books = page.books ? { ...page.books, items: await decorateWithReadingStatus(page.books.items) } : null;
      return { navigation: page.navigation, books };
    },
    initialPageParam: href,
    // Catalog cursors are always absolute-URL strings (opdsCalibreClient) or
    // mock-catalog: keys (httpCalibreClient) — never the numeric offsets
    // PaginatedBooks.nextPageParam's type also allows for the main library
    // query, so narrow explicitly rather than widening TPageParam to
    // `string | number`.
    getNextPageParam: (lastPage) =>
      typeof lastPage.books?.nextPageParam === 'string' ? lastPage.books.nextPageParam : undefined,
  });
}
