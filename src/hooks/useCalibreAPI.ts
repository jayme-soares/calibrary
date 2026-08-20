import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { calibreClient, type ConnectionConfig } from '../services/calibre';

export function useTestConnection() {
  return useMutation({
    mutationFn: (config: ConnectionConfig) => calibreClient.testConnection(config),
  });
}

export function useBooksInfinite(search: string) {
  return useInfiniteQuery({
    queryKey: ['books', search],
    queryFn: ({ pageParam }) => calibreClient.getBooks({ pageParam, search }),
    // undefined (not 0) so httpCalibreClient's `?? 0` and opdsCalibreClient's
    // "no cursor yet -> use the root feed URL" both see "first page" cleanly.
    initialPageParam: undefined as string | number | undefined,
    getNextPageParam: (lastPage) => lastPage.nextPageParam ?? undefined,
  });
}

export function useBookDetail(bookId: string | undefined) {
  return useQuery({
    queryKey: ['book', bookId],
    queryFn: () => calibreClient.getBookDetail(bookId as string),
    enabled: !!bookId,
    retry: false, // opdsCalibreClient's lookup is best-effort; don't hammer it on failure
  });
}
