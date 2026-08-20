import { create } from 'zustand';
import type { BookFormat } from '../services/calibre/types';

interface NavSignal {
  type: 'next' | 'prev';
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

  openBook: (bookId: string, format: BookFormat) => void;
  setPosition: (position: string, percentage: number) => void;
  setTotals: (totals: { totalLocations?: number; totalPages?: number }) => void;
  setChromeVisible: (visible: boolean) => void;
  toggleChrome: () => void;
  requestNav: (type: 'next' | 'prev') => void;
  reset: () => void;
}

export const useReaderStore = create<ReaderState>((set) => ({
  bookId: null,
  format: null,
  position: null,
  percentage: 0,
  totalLocations: null,
  totalPages: null,
  chromeVisible: true,
  navSignal: null,

  openBook: (bookId, format) =>
    set({
      bookId,
      format,
      position: null,
      percentage: 0,
      totalLocations: null,
      totalPages: null,
      chromeVisible: true,
      navSignal: null,
    }),

  setPosition: (position, percentage) => set({ position, percentage }),

  setTotals: (totals) => set(totals),

  setChromeVisible: (visible) => set({ chromeVisible: visible }),

  toggleChrome: () => set((s) => ({ chromeVisible: !s.chromeVisible })),

  requestNav: (type) =>
    set((s) => ({ navSignal: { type, id: (s.navSignal?.id ?? 0) + 1 } })),

  reset: () =>
    set({
      bookId: null,
      format: null,
      position: null,
      percentage: 0,
      totalLocations: null,
      totalPages: null,
      chromeVisible: true,
      navSignal: null,
    }),
}));
