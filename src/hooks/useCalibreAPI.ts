import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { calibreClient, type ConnectionConfig } from '../services/calibre';

const PAGE_SIZE = 20;

export function useTestConnection() {
  return useMutation({
    mutationFn: (config: ConnectionConfig) => calibreClient.testConnection(config),
  });
}

export function useBooksInfinite(search: string) {
  return useInfiniteQuery({
    queryKey: ['books', search],
    queryFn: ({ pageParam }) =>
      calibreClient.getBooks({ limit: PAGE_SIZE, offset: pageParam, search }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const nextOffset = lastPage.offset + lastPage.items.length;
      return nextOffset < lastPage.total ? nextOffset : undefined;
    },
  });
}

export function useBookDetail(bookId: string | undefined) {
  return useQuery({
    queryKey: ['book', bookId],
    queryFn: () => calibreClient.getBookDetail(bookId as string),
    enabled: !!bookId,
  });
}
