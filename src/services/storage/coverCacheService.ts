import { getDb } from './db';

/**
 * Persistent blob cache for cover images, keyed by their (authenticated)
 * source URL. useAuthenticatedImageUrl checks this before hitting the
 * network — without it, every mount (including re-scrolling back onto a
 * card, or reopening the app) re-fetches the cover via an authenticated
 * request. No TTL/eviction: covers are static once published and now
 * thumbnail-sized (see opdsParser's thumbnail-first cover selection), so
 * unbounded growth here is a non-issue in practice.
 */
export async function getCachedCoverBlob(url: string): Promise<Blob | undefined> {
  const db = await getDb();
  const record = await db.get('coverCache', url);
  return record?.blob;
}

export async function putCachedCoverBlob(url: string, blob: Blob): Promise<void> {
  const db = await getDb();
  await db.put('coverCache', { url, blob, cachedAt: Date.now() });
}
