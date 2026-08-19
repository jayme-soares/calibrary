/**
 * Shared Calibre Web API types. Both the mock (MSW-intercepted) and future
 * real-server traffic flow through httpCalibreClient using these same shapes,
 * so there is nothing format-specific to reconcile when a live server is
 * finally wired up.
 */

export type BookFormat = 'epub' | 'pdf';

export type ReadingStatus = 'unread' | 'reading' | 'read';

export interface Book {
  id: string;
  title: string;
  authors: string[];
  series?: string;
  seriesIndex?: number;
  rating?: number; // 0-5
  coverUrl: string;
  formats: BookFormat[];
  tags?: string[];
  readingStatus: ReadingStatus;
}

export interface BookDetail extends Book {
  synopsis: string;
  publishedDate?: string;
  language?: string;
  sizeBytes: Partial<Record<BookFormat, number>>;
}

export interface PaginatedBooks {
  items: Book[];
  total: number;
  limit: number;
  offset: number;
}

export interface GetBooksParams {
  limit: number;
  offset: number;
  search?: string;
  sort?: 'title' | 'author' | 'recent';
}

export interface ConnectionConfig {
  serverUrl: string;
  username: string;
  password: string;
}

export type DownloadProgressCallback = (percent: number) => void;
