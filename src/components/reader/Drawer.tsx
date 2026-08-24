import type { ReactNode } from 'react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * Shared slide-over panel used by both TocPanel (chapter index) and
 * HighlightsPanel (saved highlights) — same overlay/animation/close
 * mechanics, different content. Slides in from the right, backdrop click or
 * the header's close button both dismiss.
 */
export function Drawer({ open, onClose, title, children }: DrawerProps) {
  return (
    <div
      // Kept mounted (not conditionally rendered) so the slide transition
      // plays both ways; pointer-events off while closed so it never
      // intercepts taps on the reader underneath.
      className={`fixed inset-0 z-20 ${open ? '' : 'pointer-events-none'}`}
      aria-hidden={!open}
    >
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/40 transition-opacity ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-label={title}
        className={`absolute right-0 top-0 flex h-full w-full max-w-sm flex-col border-l border-[var(--reader-border)] bg-[var(--reader-bg)] text-[var(--reader-text)] shadow-xl transition-transform ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--reader-border)] px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="touch-target flex items-center justify-center rounded-md text-lg hover:bg-[var(--reader-border)]/40"
          >
            ✕
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
