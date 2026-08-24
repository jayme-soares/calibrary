import { getDb, progressKey } from './db';
import type { BookFormat, DownloadProgressCallback } from '../calibre/types';
import { calibreClient } from '../calibre';

/** Rough low-quota threshold: warn if less than this much storage remains. */
const LOW_QUOTA_BYTES = 50 * 1024 * 1024; // 50MB

export interface QuotaCheck {
  ok: boolean;
  remainingBytes: number | null; // null if the API isn't available
}

export async function checkQuota(): Promise<QuotaCheck> {
  if (!navigator.storage?.estimate) {
    return { ok: true, remainingBytes: null };
  }
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  const remaining = quota - usage;
  return { ok: remaining > LOW_QUOTA_BYTES, remainingBytes: remaining };
}

export async function getCachedBook(bookId: string, format: BookFormat) {
  const db = await getDb();
  return db.get('bookFiles', progressKey(bookId, format));
}

export async function isBookCached(bookId: string, format: BookFormat): Promise<boolean> {
  return (await getCachedBook(bookId, format)) !== undefined;
}

/**
 * All `${bookId}:${format}` keys currently cached offline, in one IndexedDB
 * round trip — used by the library grid to know which cards should show a
 * "downloaded" state without a per-card lookup (see LibraryPage/BookCard).
 */
export async function listCachedKeys(): Promise<string[]> {
  const db = await getDb();
  return db.getAllKeys('bookFiles');
}

/**
 * Downloads a book via calibreClient and caches it as a native Blob in
 * IndexedDB (not base64 — avoids ~33% size overhead, matters for 10MB+
 * EPUBs). Returns the cached record's blob for immediate use by the reader.
 */
export async function downloadAndCacheBook(
  bookId: string,
  format: BookFormat,
  onProgress?: DownloadProgressCallback,
  knownDownloadUrl?: string
): Promise<Blob> {
  const quota = await checkQuota();
  if (!quota.ok) {
    // Not fatal — caller decides whether to warn/block. Surface via throw
    // so UI can catch and show a low-storage message before attempting the
    // (possibly failing) write.
    console.warn('[bookCacheService] low storage quota remaining:', quota.remainingBytes);
  }

  const blob = await calibreClient.downloadBook(bookId, format, onProgress, knownDownloadUrl);
  const db = await getDb();
  await db.put('bookFiles', {
    id: progressKey(bookId, format),
    bookId,
    format,
    blob,
    sizeBytes: blob.size,
    downloadedAt: Date.now(),
  });
  return blob;
}

export async function evictCachedBook(bookId: string, format: BookFormat): Promise<void> {
  const db = await getDb();
  await db.delete('bookFiles', progressKey(bookId, format));
}
