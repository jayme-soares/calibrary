import { getDb } from '../storage/db';
import type { Book, ReadingStatus } from '../calibre/types';

/** A book at/above this percentage (in any of its downloaded formats) counts as fully read. */
const READ_THRESHOLD_PERCENT = 97;

/**
 * Real Calibre Web's OPDS feed carries no "reading status" concept at all
 * (see opdsParser's comment on Book.readingStatus) — this app tracks
 * progress itself, locally, per book+format (readingProgress store, see
 * progressService). This derives the actual unread/reading/read badge shown
 * on BookCard from that local progress instead of trusting whatever the
 * remote client returned.
 *
 * A single bulk `getAll` (not one lookup per book) so decorating a whole
 * page of results stays cheap regardless of page size.
 *
 * A book with no local progress record keeps whatever the client already
 * set (mock fixtures pre-seed varied statuses for demo purposes; real OPDS
 * books default to 'unread') — this only overrides when local progress
 * actually says something more specific.
 */
export async function decorateWithReadingStatus<T extends Book>(books: T[]): Promise<T[]> {
  if (books.length === 0) return books;

  const db = await getDb();
  const allProgress = await db.getAll('readingProgress');

  const statusByBookId = new Map<string, ReadingStatus>();
  for (const record of allProgress) {
    const status: ReadingStatus =
      record.percentage >= READ_THRESHOLD_PERCENT
        ? 'read'
        : record.percentage > 0
          ? 'reading'
          : 'unread';

    const existing = statusByBookId.get(record.bookId);
    // A book can have progress in more than one format (epub + pdf) — take
    // whichever format's status ranks "furthest along" for that book.
    if (!existing || rank(status) > rank(existing)) {
      statusByBookId.set(record.bookId, status);
    }
  }

  return books.map((book) => {
    const derived = statusByBookId.get(book.id);
    return derived ? { ...book, readingStatus: derived } : book;
  });
}

function rank(status: ReadingStatus): number {
  return status === 'read' ? 2 : status === 'reading' ? 1 : 0;
}
