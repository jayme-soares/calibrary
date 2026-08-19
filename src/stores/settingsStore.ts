import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'eink' | 'night';

interface SettingsState {
  theme: ThemeMode;
  fontSize: number; // 14-26px
  toggleTheme: () => void;
  setFontSize: (size: number) => void;
}

const MIN_FONT = 14;
const MAX_FONT = 26;

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'eink',
      fontSize: 18,
      toggleTheme: () =>
        set((s) => ({ theme: s.theme === 'eink' ? 'night' : 'eink' })),
      setFontSize: (size) =>
        set({ fontSize: Math.min(MAX_FONT, Math.max(MIN_FONT, size)) }),
    }),
    { name: 'calibre-reader-settings' }
  )
);

/** Applies the current theme to <html data-theme="…"> so CSS vars cascade globally. */
export function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
}
