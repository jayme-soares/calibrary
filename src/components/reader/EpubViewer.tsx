import { useEffect, useRef } from 'react';
import ePub, { type Book, type Rendition } from 'epubjs';
import { useSettingsStore } from '../../stores/settingsStore';
import { useReaderStore } from '../../stores/readerStore';
import { saveProgressDebounced } from '../../services/reader/progressService';

interface EpubViewerProps {
  bookId: string;
  fileBlob: Blob;
  initialCfi: string | null;
}

/**
 * Epub.js manages its own DOM (renders into an internal iframe), so it is
 * driven imperatively inside a single effect keyed on the file identity,
 * never declaratively via JSX children.
 *
 * StrictMode risk (flagged in the plan): React 18 dev mode double-invokes
 * this effect. `initializedRef` guards against building a second Book while
 * one is already mid-construction, and cleanup always calls destroy() on
 * whatever was actually created — never assumed. `cancelled` guards against
 * async work (locations.generate) resolving after unmount and touching a
 * destroyed rendition.
 *
 * NOTE: if `rendition.display()` appears to hang forever with no error in a
 * background/non-visible browser tab, that's very likely Chrome throttling
 * requestAnimationFrame for backgrounded tabs (epub.js's layout manager
 * relies on it) — not an app bug. Confirmed live in a foregrounded tab that
 * this same code renders correctly.
 */
export function EpubViewer({ bookId, fileBlob, initialCfi }: EpubViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bookRef = useRef<Book | null>(null);
  const renditionRef = useRef<Rendition | null>(null);
  // Set only after the FIRST rendition.display() resolves. renderTo()
  // returns a Rendition synchronously, but its internal manager/queue
  // aren't fully set up until display() completes — calling next()/prev()
  // before that threw "Cannot read properties of undefined (reading
  // 'next')" from inside epub.js itself (confirmed live). Keyboard nav and
  // the ReaderControls buttons both go through this guard now.
  const renditionReadyRef = useRef(false);

  const theme = useSettingsStore((s) => s.theme);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const setPosition = useReaderStore((s) => s.setPosition);
  const setTotals = useReaderStore((s) => s.setTotals);
  const toggleChrome = useReaderStore((s) => s.toggleChrome);
  const format = useReaderStore((s) => s.format);

  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;
    let book: Book | null = null;
    let rendition: Rendition | null = null;

    (async () => {
      const arrayBuffer = await fileBlob.arrayBuffer();
      // Guard: if this effect was already cleaned up (StrictMode double
      // invoke, or a fast bookId/format change) before the async read
      // finished, never construct — nothing left to attach to.
      if (cancelled || !containerRef.current) return;

      book = ePub(arrayBuffer);
      bookRef.current = book;

      rendition = book.renderTo(containerRef.current, {
        width: '100%',
        height: '100%',
        flow: 'paginated',
        spread: 'none',
      });
      renditionRef.current = rendition;

      applyRenditionTheme(rendition, theme, fontSize);

      rendition.on('relocated', (location: { start: { cfi: string; percentage: number } }) => {
        if (cancelled) return;
        const pct = Math.round(location.start.percentage * 100);
        setPosition(location.start.cfi, pct);
        saveProgressDebounced({
          bookId,
          format: 'epub',
          position: location.start.cfi,
          percentage: pct,
        });
      });

      // Tap the reading surface to toggle chrome visibility (header/controls),
      // maximizing reading area — events happen inside epub.js's iframe, so we
      // must attach via rendition hooks, not the outer React DOM.
      rendition.on('click', () => {
        if (!cancelled) toggleChrome();
      });

      // Swipe navigation: epub.js's rendition content lives inside an
      // iframe, so standard React/DOM touch listeners on the outer wrapper
      // never see these events — they must be attached via rendition's own
      // forwarded touch hooks instead (see plan's EPUB-vs-PDF gesture split).
      let touchStartX = 0;
      rendition.on('touchstart', (event: TouchEvent) => {
        touchStartX = event.changedTouches[0]?.screenX ?? 0;
      });
      rendition.on('touchend', (event: TouchEvent) => {
        const deltaX = (event.changedTouches[0]?.screenX ?? 0) - touchStartX;
        const SWIPE_THRESHOLD = 40;
        if (cancelled || !rendition) return;
        if (deltaX > SWIPE_THRESHOLD) rendition.prev();
        else if (deltaX < -SWIPE_THRESHOLD) rendition.next();
      });

      book.ready
        .then(() => book!.locations.generate(1000))
        .then(() => {
          if (cancelled) return;
          setTotals({ totalLocations: book!.locations.length() });
        })
        .catch(() => {
          // Non-fatal: percentage falls back to epub.js's own relocated %.
        });

      try {
        await rendition.display(initialCfi ?? undefined);
      } catch {
        // If the saved CFI is stale/invalid, fall back to the start of the book.
        if (!cancelled) await rendition.display();
      }
      if (!cancelled) renditionReadyRef.current = true;
    })();

    return () => {
      cancelled = true;
      renditionReadyRef.current = false;
      rendition?.destroy();
      book?.destroy();
      bookRef.current = null;
      renditionRef.current = null;
    };
    // Re-run only when the actual file/book changes — theme/fontSize are
    // pushed via the effect below without tearing down the rendition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, fileBlob]);

  // Push theme/font-size into the live rendition without recreating it —
  // epub.js content lives in its own iframe, so page-level CSS vars don't
  // reach it automatically.
  useEffect(() => {
    if (renditionRef.current) applyRenditionTheme(renditionRef.current, theme, fontSize);
  }, [theme, fontSize]);

  // Both keyboard nav and ReaderControls' buttons go through this: guards
  // on renditionReadyRef (see its declaration) and swallows whatever
  // epub.js throws internally rather than letting it become an uncaught
  // exception that takes the whole app down (there's no error boundary
  // above the reader route — one bad navigation call must not be fatal).
  function safeNavigate(direction: 'next' | 'prev') {
    if (!renditionRef.current || !renditionReadyRef.current) return;
    try {
      if (direction === 'next') renditionRef.current.next();
      else renditionRef.current.prev();
    } catch (err) {
      console.warn('[EpubViewer] navigation failed:', err);
    }
  }

  // Keyboard navigation: epub.js's iframe steals focus, so listen at the
  // window level rather than relying on the container's own key events.
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') safeNavigate('next');
      if (e.key === 'ArrowLeft') safeNavigate('prev');
    }
    window.addEventListener('keyup', handleKey);
    return () => window.removeEventListener('keyup', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ReaderControls' prev/next buttons — see readerStore.navSignal's comment
  // for why this is a store signal rather than a prop, and skipOnMount so
  // the leftover signal from whichever book was open previously doesn't
  // fire a spurious page-turn against this fresh rendition.
  const navSignal = useReaderStore((s) => s.navSignal);
  const skipInitialNav = useRef(true);
  useEffect(() => {
    if (skipInitialNav.current) {
      skipInitialNav.current = false;
      return;
    }
    if (navSignal) safeNavigate(navSignal.type);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navSignal]);

  return (
    <div
      ref={containerRef}
      className="reader-surface h-full w-full"
      data-format={format ?? undefined}
    />
  );
}

function applyRenditionTheme(rendition: Rendition, theme: 'eink' | 'night', fontSize: number) {
  const palette =
    theme === 'night'
      ? { bg: '#1a1a1a', text: '#e8e6e1' }
      : { bg: '#e8e6e1', text: '#1a1a1a' };

  rendition.themes.default({
    body: {
      background: `${palette.bg} !important`,
      color: `${palette.text} !important`,
      'font-family': 'Georgia, Garamond, serif !important',
      'line-height': '1.95 !important',
    },
  });
  rendition.themes.fontSize(`${fontSize}px`);
}
