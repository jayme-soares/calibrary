import { HIGHLIGHT_COLORS } from '../../services/reader/highlightsService';

interface HighlightSelectionToolbarProps {
  top: number;
  left: number;
  onPick: (color: string) => void;
}

/**
 * Floating color-picker shown right after the reader selects text in an
 * EPUB (see EpubViewer's rendition.on('selected', ...)) — tapping a swatch
 * saves the highlight. Positioned with `position: fixed` using viewport
 * coordinates computed from the selection's own bounding rect (projected
 * out of epub.js's internal iframe) — see EpubViewer for that math.
 */
export function HighlightSelectionToolbar({ top, left, onPick }: HighlightSelectionToolbarProps) {
  return (
    <div
      style={{ top, left, transform: 'translate(-50%, -100%)' }}
      className="fixed z-30 flex -translate-y-2 items-center gap-1.5 rounded-full border border-[var(--reader-border)] bg-[var(--reader-bg)] p-1.5 shadow-lg"
    >
      {HIGHLIGHT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onPick(color)}
          aria-label={`Highlight in ${color}`}
          style={{ backgroundColor: color }}
          className="h-7 w-7 rounded-full border border-black/10 transition hover:scale-110"
        />
      ))}
    </div>
  );
}
