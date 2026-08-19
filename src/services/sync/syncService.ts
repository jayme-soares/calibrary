import type { ReadingProgressRecord } from '../storage/db';

/**
 * Seam for future server-side progress sync. Today this is a no-op stub —
 * local IndexedDB (progressService) is the source of truth. Implementing
 * real sync later means filling this function in (e.g. POST to a Calibre
 * Web sync endpoint or a custom backend) without touching any reader
 * component, since progressService already calls this after every local
 * write and swallows/ignores its result.
 */
export async function syncToServer(_record: ReadingProgressRecord): Promise<void> {
  // Intentionally empty for now.
  return Promise.resolve();
}
