import { useQuery } from '@tanstack/react-query';
import { listCachedKeys } from '../services/storage/bookCacheService';

export const CACHED_BOOK_IDS_QUERY_KEY = ['cachedBookIds'];

/**
 * Which `${bookId}:${format}` keys (see progressKey in storage/db.ts) are
 * downloaded for offline reading — shared across every BookCard via React
 * Query's cache (same queryKey → one underlying IndexedDB read, not one per
 * card). Download/remove actions invalidate this key so every card
 * re-renders its badge together.
 */
export function useCachedBookIds() {
  return useQuery({
    queryKey: CACHED_BOOK_IDS_QUERY_KEY,
    queryFn: async () => new Set(await listCachedKeys()),
    staleTime: Infinity, // only ever changes via explicit invalidation after download/remove
  });
}
