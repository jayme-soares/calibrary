import { getDb } from '../storage/db';
import type { HighlightRecord } from '../storage/db';

export type { HighlightRecord };

/** Kindle-style highlight color choices, shared by the selection toolbar and the edit popover. */
export const HIGHLIGHT_COLORS = ['#fde047', '#86efac', '#93c5fd', '#f9a8d4'] as const;

function uuid(): string {
  return crypto.randomUUID();
}

export async function listHighlights(bookId: string): Promise<HighlightRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('highlights', 'by-bookId', bookId);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addHighlight(input: {
  bookId: string;
  cfiRange: string;
  text: string;
  color: string;
  note?: string;
}): Promise<HighlightRecord> {
  const db = await getDb();
  const now = Date.now();
  const record: HighlightRecord = {
    id: uuid(),
    bookId: input.bookId,
    format: 'epub',
    cfiRange: input.cfiRange,
    text: input.text,
    color: input.color,
    note: input.note,
    createdAt: now,
    updatedAt: now,
  };
  await db.put('highlights', record);
  return record;
}

export async function updateHighlight(
  id: string,
  patch: Partial<Pick<HighlightRecord, 'color' | 'note'>>
): Promise<HighlightRecord | undefined> {
  const db = await getDb();
  const existing = await db.get('highlights', id);
  if (!existing) return undefined;
  const updated: HighlightRecord = { ...existing, ...patch, updatedAt: Date.now() };
  await db.put('highlights', updated);
  return updated;
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('highlights', id);
}
