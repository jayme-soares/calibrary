import { getDb } from './db';
import type { Book } from '../calibre/types';

/**
 * Snapshot of the most recently-seen first page of the library grid,
 * keyed by search term (an empty string for the default unfiltered view).
 * useBooksInfinite hydrates from this on mount so LibraryPage can render
 * something instantly instead of a loading skeleton on every visit, while
 * the real query still runs and replaces it once it resolves.
 */
export async function getCachedFirstPage(
  search: string
): Promise<{ items: Book[]; nextPageParam: string | number | null } | undefined> {
  const db = await getDb();
  const record = await db.get('libraryFirstPage', search);
  return record ? { items: record.items, nextPageParam: record.nextPageParam } : undefined;
}

export async function setCachedFirstPage(
  search: string,
  page: { items: Book[]; nextPageParam: string | number | null }
): Promise<void> {
  const db = await getDb();
  await db.put('libraryFirstPage', {
    search,
    items: page.items,
    nextPageParam: page.nextPageParam,
    cachedAt: Date.now(),
  });
}
