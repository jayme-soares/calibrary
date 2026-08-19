import { create } from 'zustand';
import type { BookFormat } from '../services/calibre/types';

interface ReaderState {
  bookId: string | null;
  format: BookFormat | null;
  position: string | null; // CFI (epub) or page number as string (pdf)
  percentage: number;
  totalLocations: number | null;
  totalPages: number | null;
  chromeVisible: boolean;

  openBook: (bookId: string, format: BookFormat) => void;
  setPosition: (position: string, percentage: number) => void;
  setTotals: (totals: { totalLocations?: number; totalPages?: number }) => void;
  setChromeVisible: (visible: boolean) => void;
  toggleChrome: () => void;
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

  openBook: (bookId, format) =>
    set({
      bookId,
      format,
      position: null,
      percentage: 0,
      totalLocations: null,
      totalPages: null,
      chromeVisible: true,
    }),

  setPosition: (position, percentage) => set({ position, percentage }),

  setTotals: (totals) => set(totals),

  setChromeVisible: (visible) => set({ chromeVisible: visible }),

  toggleChrome: () => set((s) => ({ chromeVisible: !s.chromeVisible })),

  reset: () =>
    set({
      bookId: null,
      format: null,
      position: null,
      percentage: 0,
      totalLocations: null,
      totalPages: null,
      chromeVisible: true,
    }),
}));
