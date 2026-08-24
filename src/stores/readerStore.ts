import { create } from 'zustand';
import type { BookFormat } from '../services/calibre/types';

interface NavSignal {
  type: 'next' | 'prev';
  id: number;
}

/**
 * One entry in the chapter index (TocPanel). `target` is opaque outside the
 * viewer that produced it: EpubViewer sets it to a navigation href
 * (consumed via `rendition.display(href)`), PdfViewer sets it to a resolved
 * 1-based page number as a string (pdf.js outline `dest` entries are
 * resolved to a page up front — see PdfViewer — so TocPanel never needs to
 * know about pdf.js destinations).
 */
export interface TocItem {
  id: string;
  label: string;
  target: string;
  subitems?: TocItem[];
}

interface DisplaySignal {
  target: string;
  id: number;
}

interface ReaderState {
  bookId: string | null;
  format: BookFormat | null;
  position: string | null; // CFI (epub) or page number as string (pdf)
  percentage: number;
  totalLocations: number | null;
  totalPages: number | null;
  chromeVisible: boolean;
  /**
   * ReaderControls' prev/next buttons live outside EpubViewer/PdfViewer
   * (which own the actual pagination logic per-format) — this is the
   * cross-component signal that connects them without prop-drilling
   * through ReaderPage. Each viewer watches it via a useEffect and calls
   * its own next()/prev(); `id` increments on every request so repeated
   * clicks of the same type are each seen as a distinct signal.
   */
  navSignal: NavSignal | null;
  /** Chapter index for the current book, once the viewer has parsed it — see TocItem. */
  toc: TocItem[];
  /**
   * TocPanel/HighlightsPanel's "jump to" action — same cross-component
   * signal pattern as navSignal, since the actual display() call has to
   * happen inside whichever viewer owns the rendition/canvas.
   */
  displaySignal: DisplaySignal | null;

  openBook: (bookId: string, format: BookFormat) => void;
  setPosition: (position: string, percentage: number) => void;
  setTotals: (totals: { totalLocations?: number; totalPages?: number }) => void;
  setChromeVisible: (visible: boolean) => void;
  toggleChrome: () => void;
  requestNav: (type: 'next' | 'prev') => void;
  setToc: (toc: TocItem[]) => void;
  requestDisplay: (target: string) => void;
  reset: () => void;
}

const RESET_FIELDS: Pick<
  ReaderState,
  | 'position'
  | 'percentage'
  | 'totalLocations'
  | 'totalPages'
  | 'chromeVisible'
  | 'navSignal'
  | 'toc'
  | 'displaySignal'
> = {
  position: null,
  percentage: 0,
  totalLocations: null,
  totalPages: null,
  chromeVisible: true,
  navSignal: null,
  toc: [],
  displaySignal: null,
};

export const useReaderStore = create<ReaderState>((set) => ({
  bookId: null,
  format: null,
  ...RESET_FIELDS,

  openBook: (bookId, format) => set({ bookId, format, ...RESET_FIELDS }),

  setPosition: (position, percentage) => set({ position, percentage }),

  setTotals: (totals) => set(totals),

  setChromeVisible: (visible) => set({ chromeVisible: visible }),

  toggleChrome: () => set((s) => ({ chromeVisible: !s.chromeVisible })),

  requestNav: (type) =>
    set((s) => ({ navSignal: { type, id: (s.navSignal?.id ?? 0) + 1 } })),

  setToc: (toc) => set({ toc }),

  requestDisplay: (target) =>
    set((s) => ({ displaySignal: { target, id: (s.displaySignal?.id ?? 0) + 1 } })),

  reset: () => set({ bookId: null, format: null, ...RESET_FIELDS }),
}));
