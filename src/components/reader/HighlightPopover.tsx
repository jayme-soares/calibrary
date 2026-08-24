import { useState } from 'react';
import { HIGHLIGHT_COLORS, type HighlightRecord } from '../../services/reader/highlightsService';

interface HighlightPopoverProps {
  top: number;
  left: number;
  highlight: HighlightRecord;
  onChangeColor: (color: string) => void;
  onSaveNote: (note: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

/**
 * Opened by tapping an existing highlight mark in the EPUB (see
 * EpubViewer's rendition.annotations.add(..., onClick)) — lets the reader
 * re-color it, attach/edit a free-text note, or delete it. Same
 * fixed-position-from-viewport-rect approach as HighlightSelectionToolbar.
 */
export function HighlightPopover({
  top,
  left,
  highlight,
  onChangeColor,
  onSaveNote,
  onDelete,
  onClose,
}: HighlightPopoverProps) {
  const [note, setNote] = useState(highlight.note ?? '');

  return (
    <div
      style={{ top, left, transform: 'translate(-50%, -100%)' }}
      className="fixed z-30 w-72 -translate-y-2 rounded-lg border border-[var(--reader-border)] bg-[var(--reader-bg)] p-3 shadow-lg"
    >
      <p className="mb-2 line-clamp-3 text-xs italic text-[var(--reader-muted)]">
        “{highlight.text}”
      </p>

      <div className="mb-2 flex items-center gap-1.5">
        {HIGHLIGHT_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onChangeColor(color)}
            aria-label={`Change to ${color}`}
            style={{ backgroundColor: color }}
            className={`h-6 w-6 rounded-full border transition hover:scale-110 ${
              highlight.color === color ? 'border-2 border-[var(--reader-text)]' : 'border-black/10'
            }`}
          />
        ))}
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if (note !== (highlight.note ?? '')) onSaveNote(note);
        }}
        placeholder="Add a note…"
        rows={2}
        className="mb-2 w-full resize-none rounded-md border border-[var(--reader-border)] bg-transparent p-1.5 text-xs"
      />

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onDelete}
          className="touch-target rounded-md px-2 text-xs font-medium text-red-600 hover:bg-red-600/10"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={() => {
            if (note !== (highlight.note ?? '')) onSaveNote(note);
            onClose();
          }}
          className="touch-target rounded-md px-2 text-xs font-medium hover:bg-[var(--reader-border)]/40"
        >
          Done
        </button>
      </div>
    </div>
  );
}
