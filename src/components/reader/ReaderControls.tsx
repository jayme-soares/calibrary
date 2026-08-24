import { useState } from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { useReaderStore } from '../../stores/readerStore';
import { TocPanel } from './TocPanel';
import { HighlightsPanel } from './HighlightsPanel';

const FONT_STEP = 2;

export function ReaderControls() {
  const { theme, fontSize, toggleTheme, setFontSize } = useSettingsStore();
  const chromeVisible = useReaderStore((s) => s.chromeVisible);
  const format = useReaderStore((s) => s.format);
  const toc = useReaderStore((s) => s.toc);

  const [activePanel, setActivePanel] = useState<'toc' | 'highlights' | null>(null);

  return (
    <>
      <div
        data-hidden={!chromeVisible}
        className="reader-chrome absolute right-2 top-14 z-10 flex flex-col gap-2 rounded-lg border border-[var(--reader-border)] bg-[var(--reader-bg)]/95 p-2 backdrop-blur"
      >
        <button
          type="button"
          onClick={() => setFontSize(fontSize + FONT_STEP)}
          aria-label="Increase font size"
          className="touch-target rounded-md text-lg font-semibold hover:bg-[var(--reader-border)]/40"
        >
          A+
        </button>
        <button
          type="button"
          onClick={() => setFontSize(fontSize - FONT_STEP)}
          aria-label="Decrease font size"
          className="touch-target rounded-md text-sm font-semibold hover:bg-[var(--reader-border)]/40"
        >
          A−
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle day/night theme"
          className="touch-target rounded-md text-lg hover:bg-[var(--reader-border)]/40"
        >
          {theme === 'eink' ? '🌙' : '☀️'}
        </button>
        <button
          type="button"
          onClick={() => setActivePanel('toc')}
          disabled={toc.length === 0}
          aria-label="Chapter index"
          title={toc.length === 0 ? 'No chapter index available for this book' : 'Chapter index'}
          className="touch-target rounded-md text-lg hover:bg-[var(--reader-border)]/40 disabled:opacity-30"
        >
          ☰
        </button>
        {/* Highlighting is EPUB-only for now — PDF pages have no selectable
            text layer yet (see PdfViewer/plan). */}
        {format === 'epub' && (
          <button
            type="button"
            onClick={() => setActivePanel('highlights')}
            aria-label="Highlights"
            className="touch-target rounded-md text-lg hover:bg-[var(--reader-border)]/40"
          >
            🖊️
          </button>
        )}
        {format === 'pdf' && (
          <span className="px-1 text-center text-[10px] text-[var(--reader-muted)]">
            Night mode is an approximation for PDF pages
          </span>
        )}
      </div>

      <TocPanel open={activePanel === 'toc'} onClose={() => setActivePanel(null)} />
      {format === 'epub' && (
        <HighlightsPanel open={activePanel === 'highlights'} onClose={() => setActivePanel(null)} />
      )}
    </>
  );
}
