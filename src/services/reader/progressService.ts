import { getDb, progressKey, HISTORY_LIMIT, type ReadingProgressRecord } from '../storage/db';
import type { BookFormat } from '../calibre/types';
import { syncToServer } from '../sync/syncService';

/**
 * Debounced writer: rapid page-turns shouldn't hammer IndexedDB. Keyed per
 * bookId+format so a book downloaded in both formats keeps independent
 * positions (CFI vs page number aren't comparable).
 */
const DEBOUNCE_MS = 2000;
const pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();

export async function getProgress(
  bookId: string,
  format: BookFormat
): Promise<ReadingProgressRecord | undefined> {
  const db = await getDb();
  return db.get('readingProgress', progressKey(bookId, format));
}

export function saveProgressDebounced(
  record: Omit<ReadingProgressRecord, 'id' | 'updatedAt'>
): void {
  const key = progressKey(record.bookId, record.format);
  const existingTimer = pendingWrites.get(key);
  if (existingTimer) clearTimeout(existingTimer);

  const timer = setTimeout(() => {
    pendingWrites.delete(key);
    void saveProgressNow(record);
  }, DEBOUNCE_MS);
  pendingWrites.set(key, timer);
}

export async function saveProgressNow(
  record: Omit<ReadingProgressRecord, 'id' | 'updatedAt'>
): Promise<void> {
  const db = await getDb();
  const full: ReadingProgressRecord = {
    ...record,
    id: progressKey(record.bookId, record.format),
    updatedAt: Date.now(),
  };
  await db.put('readingProgress', full);
  // Fire-and-forget seam for future server sync; never blocks/fails the UI.
  void syncToServer(full);
}

export async function recordHistory(entry: {
  bookId: string;
  format: BookFormat;
  title: string;
  coverUrl: string;
}): Promise<void> {
  const db = await getDb();
  const id = progressKey(entry.bookId, entry.format);
  await db.put('history', { ...entry, id, updatedAt: Date.now() });

  // Evict oldest beyond the last-5 cap.
  const all = await db.getAllFromIndex('history', 'by-updatedAt');
  if (all.length > HISTORY_LIMIT) {
    const toEvict = all.slice(0, all.length - HISTORY_LIMIT);
    await Promise.all(toEvict.map((r) => db.delete('history', r.id)));
  }
}

export async function getHistory() {
  const db = await getDb();
  const all = await db.getAllFromIndex('history', 'by-updatedAt');
  return all.reverse(); // most recent first
}
