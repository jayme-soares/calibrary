import { useEffect, useState } from 'react';
import { useReaderStore } from '../../stores/readerStore';
import {
  deleteHighlight,
  listHighlights,
  type HighlightRecord,
} from '../../services/reader/highlightsService';
import { Drawer } from './Drawer';

interface HighlightsPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Full highlights management view for the current book — the inline
 * HighlightPopover (opened by tapping a mark in the text) covers quick
 * edit/delete in place, this is the "see everything, jump to any of them"
 * view, opened from ReaderControls' highlighter button. Re-reads from
 * IndexedDB every time it's opened (`open` flipping false→true), which is
 * sufficient since the reader can't interact with the text underneath while
 * this drawer is up — no case where a highlight changes while it's open.
 */
export function HighlightsPanel({ open, onClose }: HighlightsPanelProps) {
  const bookId = useReaderStore((s) => s.bookId);
  const requestDisplay = useReaderStore((s) => s.requestDisplay);
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);

  useEffect(() => {
    if (!open || !bookId) return;
    void listHighlights(bookId).then(setHighlights);
  }, [open, bookId]);

  async function handleDelete(id: string) {
    await deleteHighlight(id);
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  }

  function jumpTo(cfiRange: string) {
    requestDisplay(cfiRange);
    onClose();
  }

  return (
    <Drawer open={open} onClose={onClose} title="Highlights">
      {highlights.length === 0 ? (
        <p className="p-4 text-sm text-[var(--reader-muted)]">
          Select some text in the book to save your first highlight.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--reader-border)]">
          {highlights.map((h) => (
            <li key={h.id} className="p-3">
              <button
                type="button"
                onClick={() => jumpTo(h.cfiRange)}
                className="block w-full text-left"
              >
                <span
                  aria-hidden
                  style={{ backgroundColor: h.color }}
                  className="mb-1 inline-block h-2.5 w-2.5 rounded-full align-middle"
                />
                <p className="line-clamp-3 text-sm">“{h.text}”</p>
                {h.note && <p className="mt-1 text-xs text-[var(--reader-muted)]">{h.note}</p>}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(h.id)}
                className="touch-target mt-1 rounded-md px-1 text-xs font-medium text-red-600 hover:bg-red-600/10"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
