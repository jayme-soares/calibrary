import { useReaderStore } from '../../stores/readerStore';

/**
 * Estimated time remaining is a rough heuristic, not an exact figure (per
 * spec): for EPUB we assume ~250 wpm against locations (~150 words/location,
 * a common epub.js convention), for PDF ~1.5 min/page.
 */
function estimateMinutesRemaining(): number | null {
  const { format, percentage, totalLocations, totalPages, position } = useReaderStore.getState();
  if (format === 'epub' && totalLocations) {
    const remainingLocations = Math.round(totalLocations * (1 - percentage / 100));
    const wordsRemaining = remainingLocations * 150;
    return Math.max(0, Math.round(wordsRemaining / 250));
  }
  if (format === 'pdf' && totalPages) {
    const currentPage = Number(position) || 0;
    return Math.max(0, Math.round((totalPages - currentPage) * 1.5));
  }
  return null;
}

export function ProgressBar() {
  const percentage = useReaderStore((s) => s.percentage);
  const chromeVisible = useReaderStore((s) => s.chromeVisible);
  const requestNav = useReaderStore((s) => s.requestNav);
  const minutesRemaining = estimateMinutesRemaining();

  return (
    <div
      data-hidden={!chromeVisible}
      className="reader-chrome absolute bottom-0 left-0 right-0 z-10 border-t border-[var(--reader-border)] bg-[var(--reader-bg)]/95 px-3 py-2 backdrop-blur"
    >
      <div className="mb-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--reader-border)]">
        <div
          className="h-full bg-[var(--reader-text)] transition-all"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => requestNav('prev')}
          aria-label="Previous page"
          className="touch-target flex items-center justify-center rounded-md text-lg hover:bg-[var(--reader-border)]/40"
        >
          ←
        </button>
        <div className="flex gap-3 text-xs text-[var(--reader-muted)]">
          <span>{percentage}%</span>
          {minutesRemaining !== null && <span>~{minutesRemaining} min left</span>}
        </div>
        <button
          type="button"
          onClick={() => requestNav('next')}
          aria-label="Next page"
          className="touch-target flex items-center justify-center rounded-md text-lg hover:bg-[var(--reader-border)]/40"
        >
          →
        </button>
      </div>
    </div>
  );
}
