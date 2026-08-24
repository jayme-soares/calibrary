import { useEffect, useRef, useState } from 'react';
import ePub, { type Book, type Contents, type Rendition } from 'epubjs';
import { useSettingsStore } from '../../stores/settingsStore';
import { useReaderStore } from '../../stores/readerStore';
import { saveProgressDebounced } from '../../services/reader/progressService';
import {
  addHighlight,
  deleteHighlight,
  listHighlights,
  updateHighlight,
  type HighlightRecord,
} from '../../services/reader/highlightsService';
import { HighlightSelectionToolbar } from './HighlightSelectionToolbar';
import { HighlightPopover } from './HighlightPopover';

interface EpubViewerProps {
  bookId: string;
  fileBlob: Blob;
  initialCfi: string | null;
}

const ANNOTATION_CLASS = 'calibrary-highlight';

function highlightStyles(color: string) {
  return { fill: color, 'fill-opacity': '0.4', 'mix-blend-mode': 'multiply' };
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
  // The Contents object (epub.js's per-iframe wrapper) that most recently
  // fired 'selected' — kept so the highlight-color picker can clear the
  // browser selection it was created from once the reader picks a color.
  const pendingSelectionContentsRef = useRef<Contents | null>(null);

  const theme = useSettingsStore((s) => s.theme);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const setPosition = useReaderStore((s) => s.setPosition);
  const setTotals = useReaderStore((s) => s.setTotals);
  const toggleChrome = useReaderStore((s) => s.toggleChrome);
  const format = useReaderStore((s) => s.format);
  const setToc = useReaderStore((s) => s.setToc);

  const [selectionToolbar, setSelectionToolbar] = useState<{
    cfiRange: string;
    text: string;
    top: number;
    left: number;
  } | null>(null);
  const [activePopover, setActivePopover] = useState<{
    highlight: HighlightRecord;
    top: number;
    left: number;
  } | null>(null);

  // Renders (or re-renders, after a color/edit change) one highlight as an
  // epub.js annotation. `h` is captured in the closure passed to
  // annotations.add rather than relying on whatever epub.js's click
  // callback itself hands back, which isn't documented/stable across
  // versions.
  function paintHighlight(rendition: Rendition, h: HighlightRecord) {
    rendition.annotations.remove(h.cfiRange, 'highlight');
    rendition.annotations.add(
      'highlight',
      h.cfiRange,
      {},
      (event: MouseEvent) => {
        // Defensive: the mark lives in the manager's own element (see the
        // comment below), a sibling of — not inside — the content iframe
        // that the tap-zone 'click' handler listens on, so this click
        // shouldn't reach that handler via bubbling regardless. Stopping
        // propagation here costs nothing and guards against that changing.
        event.stopPropagation();
        // Unlike the 'selected' handler below, no iframe-offset math is
        // needed here: epub.js's annotation marks are drawn by the
        // marks-pane library into the *manager's own element* (a sibling of
        // the content iframe, in this component's own document — see
        // iframe.js's `this.pane = new Pane(this.iframe, this.element)`),
        // not inside the iframe itself. getBoundingClientRect() on the
        // clicked mark is already viewport-relative in this document.
        const rect = (event.target as HTMLElement | null)?.getBoundingClientRect();
        setSelectionToolbar(null);
        setActivePopover({
          highlight: h,
          top: rect?.top ?? 0,
          left: (rect?.left ?? 0) + (rect?.width ?? 0) / 2,
        });
      },
      ANNOTATION_CLASS,
      highlightStyles(h.color)
    );
  }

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
        // A page turn invalidates any open selection/annotation popup.
        setSelectionToolbar(null);
        setActivePopover(null);
      });

      // Text selection -> highlight color picker (Kindle-style). Fires
      // after the reader lifts their finger/mouse with a non-empty
      // selection; contents.window is the iframe's own window (epub.js
      // renders each section into its own iframe), so the selection and
      // its bounding rect live there, not on the outer document.
      rendition.on('selected', (cfiRange: string, contents: Contents) => {
        if (cancelled) return;
        const selection = contents.window.getSelection?.();
        const selectedText = selection?.toString() ?? '';
        if (!selectedText.trim() || !selection || selection.rangeCount === 0) return;

        pendingSelectionContentsRef.current = contents;
        const selRect = selection.getRangeAt(0).getBoundingClientRect();
        const frameRect = (contents.window.frameElement as HTMLElement | null)?.getBoundingClientRect();
        setActivePopover(null);
        setSelectionToolbar({
          cfiRange,
          text: selectedText,
          top: (frameRect?.top ?? 0) + selRect.top,
          left: (frameRect?.left ?? 0) + selRect.left + selRect.width / 2,
        });
      });

      // Tap the reading surface to turn pages or toggle chrome, Kindle-app
      // style: left 30% = previous page, right 30% = next page, middle 40%
      // = show/hide header+controls. Uses event.target's own
      // document/window rather than a second callback arg — more robust
      // across epub.js versions than relying on an undocumented exact
      // 'click' listener signature.
      rendition.on('click', (event: MouseEvent) => {
        if (cancelled) return;
        const win = (event.target as Node | null)?.ownerDocument?.defaultView;
        // A click that's actually the tail end of a text selection (about
        // to become a highlight via the 'selected' handler above) must not
        // also be treated as a page-turn/chrome-toggle tap.
        if (win?.getSelection?.()?.toString()) return;

        setSelectionToolbar(null);
        setActivePopover(null);

        const width = win?.innerWidth ?? containerRef.current?.clientWidth ?? 0;
        const x = event.clientX;
        if (width && x < width * 0.3) safeNavigate('prev');
        else if (width && x > width * 0.7) safeNavigate('next');
        else toggleChrome();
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

      // Chapter index — epub.js already parses the EPUB's own nav/ncx
      // document; nothing to extract from raw text ourselves.
      book.loaded.navigation
        .then((nav) => {
          if (cancelled) return;
          setToc(
            nav.toc.map((item, i) => ({
              id: item.id || `toc-${i}`,
              label: item.label?.trim() || `Chapter ${i + 1}`,
              target: item.href,
              subitems: item.subitems?.map((sub, j) => ({
                id: sub.id || `toc-${i}-${j}`,
                label: sub.label?.trim() || `${i + 1}.${j + 1}`,
                target: sub.href,
              })),
            }))
          );
        })
        .catch(() => {
          // No usable navigation document — TocPanel shows its "no index" state.
        });

      // Paint any highlights saved from a previous session.
      void listHighlights(bookId).then((highlights) => {
        if (cancelled || !rendition) return;
        for (const h of highlights) paintHighlight(rendition, h);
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

  // TocPanel/HighlightsPanel "jump to" signal — same skip-on-mount pattern as navSignal.
  const displaySignal = useReaderStore((s) => s.displaySignal);
  const skipInitialDisplay = useRef(true);
  useEffect(() => {
    if (skipInitialDisplay.current) {
      skipInitialDisplay.current = false;
      return;
    }
    if (displaySignal && renditionRef.current && renditionReadyRef.current) {
      void renditionRef.current.display(displaySignal.target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displaySignal]);

  async function confirmHighlight(color: string) {
    if (!selectionToolbar) return;
    const { cfiRange, text } = selectionToolbar;
    const rendition = renditionRef.current;
    setSelectionToolbar(null);
    pendingSelectionContentsRef.current?.window.getSelection?.()?.removeAllRanges();
    pendingSelectionContentsRef.current = null;

    const record = await addHighlight({ bookId, cfiRange, text, color });
    if (rendition) paintHighlight(rendition, record);
  }

  async function changePopoverColor(color: string) {
    if (!activePopover) return;
    const updated = await updateHighlight(activePopover.highlight.id, { color });
    if (!updated || !renditionRef.current) return;
    paintHighlight(renditionRef.current, updated);
    setActivePopover({ ...activePopover, highlight: updated });
  }

  async function saveNote(note: string) {
    if (!activePopover) return;
    const updated = await updateHighlight(activePopover.highlight.id, { note });
    if (updated) setActivePopover({ ...activePopover, highlight: updated });
  }

  async function removeHighlight() {
    if (!activePopover) return;
    await deleteHighlight(activePopover.highlight.id);
    renditionRef.current?.annotations.remove(activePopover.highlight.cfiRange, 'highlight');
    setActivePopover(null);
  }

  return (
    <>
      <div
        ref={containerRef}
        className="reader-surface h-full w-full"
        data-format={format ?? undefined}
      />
      {selectionToolbar && (
        <HighlightSelectionToolbar
          top={selectionToolbar.top}
          left={selectionToolbar.left}
          onPick={(color) => void confirmHighlight(color)}
        />
      )}
      {activePopover && (
        <HighlightPopover
          // Forces a remount (resetting the popover's local note-draft
          // state) when the reader taps a different highlight mark while
          // this popover is already open, rather than reusing the same
          // instance and showing the previous highlight's stale note text.
          key={activePopover.highlight.id}
          top={activePopover.top}
          left={activePopover.left}
          highlight={activePopover.highlight}
          onChangeColor={(color) => void changePopoverColor(color)}
          onSaveNote={(note) => void saveNote(note)}
          onDelete={() => void removeHighlight()}
          onClose={() => setActivePopover(null)}
        />
      )}
    </>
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
