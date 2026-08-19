import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BookFormat } from '../calibre/types';

/** Composite key shared by readingProgress and bookFiles: `${bookId}:${format}`. */
export function progressKey(bookId: string, format: BookFormat): string {
  return `${bookId}:${format}`;
}

export interface ReadingProgressRecord {
  id: string; // progressKey(bookId, format)
  bookId: string;
  format: BookFormat;
  /** EPUB: a CFI string. PDF: a page number stored as a string. */
  position: string;
  percentage: number; // 0-100
  updatedAt: number;
  totalLocations?: number; // epub, cached once (locations.generate is expensive)
  totalPages?: number; // pdf
}

export interface BookmarkRecord {
  id: string; // uuid
  bookId: string;
  format: BookFormat;
  position: string;
  label: string;
  createdAt: number;
}

export interface HistoryRecord {
  id: string; // progressKey(bookId, format) — one history slot per book+format
  bookId: string;
  format: BookFormat;
  title: string;
  coverUrl: string;
  updatedAt: number;
}

export interface BookFileRecord {
  id: string; // progressKey(bookId, format)
  bookId: string;
  format: BookFormat;
  blob: Blob;
  sizeBytes: number;
  downloadedAt: number;
}

interface CalibreReaderDB extends DBSchema {
  readingProgress: {
    key: string;
    value: ReadingProgressRecord;
    indexes: { 'by-bookId': string };
  };
  bookmarks: {
    key: string;
    value: BookmarkRecord;
    indexes: { 'by-bookId': string };
  };
  history: {
    key: string;
    value: HistoryRecord;
    indexes: { 'by-updatedAt': number };
  };
  bookFiles: {
    key: string;
    value: BookFileRecord;
  };
}

const DB_NAME = 'calibre-reader';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CalibreReaderDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<CalibreReaderDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CalibreReaderDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const progress = db.createObjectStore('readingProgress', { keyPath: 'id' });
        progress.createIndex('by-bookId', 'bookId');

        const bookmarks = db.createObjectStore('bookmarks', { keyPath: 'id' });
        bookmarks.createIndex('by-bookId', 'bookId');

        const history = db.createObjectStore('history', { keyPath: 'id' });
        history.createIndex('by-updatedAt', 'updatedAt');

        db.createObjectStore('bookFiles', { keyPath: 'id' });
      },
    });
  }
  return dbPromise;
}

export const HISTORY_LIMIT = 5;
