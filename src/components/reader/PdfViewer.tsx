import { useEffect, useRef, useState } from 'react';
import { useSwipeable } from 'react-swipeable';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import { getPdfLoadingTask } from '../../services/reader/pdfService';
import { useReaderStore, type TocItem } from '../../stores/readerStore';
import { saveProgressDebounced } from '../../services/reader/progressService';

/**
 * pdf.js outline entries carry a `dest` (named string or an explicit
 * destination array) rather than a page number — resolved up front here so
 * TocPanel can stay format-agnostic (see readerStore.TocItem's comment) and
 * just deal in page-number strings, same as PdfViewer's own position state.
 * Entries that fail to resolve (malformed dest, missing page ref) are
 * dropped rather than shown as dead links.
 */
async function resolveOutline(
  pdf: PDFDocumentProxy,
  items: Array<{ title: string; dest: string | unknown[] | null; items: unknown[] }>,
  path: string
): Promise<TocItem[]> {
  const resolved = await Promise.all(
    items.map(async (item, i) => {
      const id = `${path}-${i}`;
      let target = '';
      try {
        const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
        const ref = Array.isArray(dest) ? dest[0] : null;
        if (ref) target = String((await pdf.getPageIndex(ref)) + 1);
      } catch {
        // Unresolvable destination — dropped below if no valid subitems either.
      }
      const subitems = item.items?.length
        ? await resolveOutline(pdf, item.items as typeof items, id)
        : undefined;
      if (!target && !subitems?.length) return null;
      return {
        id,
        label: item.title || 'Untitled',
        target: target || (subitems?.[0]?.target ?? ''),
        subitems,
      } as TocItem;
    })
  );
  return resolved.filter((item): item is TocItem => item !== null);
}

interface PdfViewerProps {
  bookId: string;
  fileBlob: Blob;
  initialPage: number | null;
}

/**
 * Fixed-layout rendering via a plain <canvas> (not react-pdf) for full
 * control over navigation/progress/theme. Unlike EpubViewer, this is
 * ordinary React-rendered DOM (no iframe), so standard touch/keyboard
 * handling works directly.
 */
export function PdfViewer({ bookId, fileBlob, initialPage }: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);

  const [pageNum, setPageNum] = useState(initialPage ?? 1);
  const [pageCount, setPageCount] = useState(0);

  const setPosition = useReaderStore((s) => s.setPosition);
  const setTotals = useReaderStore((s) => s.setTotals);
  const toggleChrome = useReaderStore((s) => s.toggleChrome);
  const setToc = useReaderStore((s) => s.setToc);

  // Load the document once per file. destroy() lives on the loading task,
  // not on the resolved PDFDocumentProxy, so both are tracked separately.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const arrayBuffer = await fileBlob.arrayBuffer();
      if (cancelled) return;
      const task = getPdfLoadingTask(arrayBuffer);
      loadingTaskRef.current = task;
      const pdf = await task.promise;
      if (cancelled) {
        void task.destroy();
        return;
      }
      pdfRef.current = pdf;
      setTotals({ totalPages: pdf.numPages });
      setPageNum((current) => Math.min(Math.max(current, 1), pdf.numPages));
      // Setting pageCount last, and always after pdfRef.current is populated,
      // is what re-triggers the page-render effect below once the document
      // becomes available — that effect depends on pageCount specifically
      // because pageNum may legitimately stay the same (e.g. initialPage=1)
      // across the doc-load, in which case a pageNum-only dependency would
      // never re-fire once pdfRef.current transitions from null to set.
      setPageCount(pdf.numPages);

      // Chapter index, if this PDF has bookmarks — not every PDF does, in
      // which case TocPanel shows its "no index" state (see resolveOutline).
      pdf
        .getOutline()
        .then((outline) => resolveOutline(pdf, outline ?? [], 'toc'))
        .then((toc) => {
          if (!cancelled) setToc(toc);
        })
        .catch(() => {
          if (!cancelled) setToc([]);
        });
    })();

    return () => {
      cancelled = true;
      void loadingTaskRef.current?.destroy();
      loadingTaskRef.current = null;
      pdfRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, fileBlob]);

  // Render the current page whenever it changes.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pdf = pdfRef.current;
      const canvas = canvasRef.current;
      if (!pdf || !canvas || pageNum < 1 || pageNum > pdf.numPages) return;

      const page = await pdf.getPage(pageNum);
      if (cancelled) return;

      const containerWidth = canvas.parentElement?.clientWidth ?? 600;
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = containerWidth / baseViewport.width;
      const viewport = page.getViewport({ scale });

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      if (cancelled) return;

      const pct = pdf.numPages > 0 ? Math.round((pageNum / pdf.numPages) * 100) : 0;
      setPosition(String(pageNum), pct);
      saveProgressDebounced({
        bookId,
        format: 'pdf',
        position: String(pageNum),
        percentage: pct,
        totalPages: pdf.numPages,
      });
    })();

    return () => {
      cancelled = true;
    };
    // pageCount is included so this effect re-runs once the document
    // finishes loading asynchronously (see comment above setPageCount).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNum, pageCount, bookId, setPosition]);

  function goNext() {
    setPageNum((p) => Math.min(p + 1, pageCount || p + 1));
  }
  function goPrev() {
    setPageNum((p) => Math.max(p - 1, 1));
  }

  const swipeHandlers = useSwipeable({
    onSwipedLeft: goNext,
    onSwipedRight: goPrev,
    trackMouse: false,
  });

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    }
    window.addEventListener('keyup', handleKey);
    return () => window.removeEventListener('keyup', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageCount]);

  // ReaderControls' prev/next buttons — see readerStore.navSignal's comment.
  const navSignal = useReaderStore((s) => s.navSignal);
  const skipInitialNav = useRef(true);
  useEffect(() => {
    if (skipInitialNav.current) {
      skipInitialNav.current = false;
      return;
    }
    if (!navSignal) return;
    if (navSignal.type === 'next') goNext();
    else goPrev();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navSignal]);

  // TocPanel's "jump to" signal — target is a 1-based page number string
  // resolved up front by resolveOutline. Same skip-on-mount pattern as navSignal.
  const displaySignal = useReaderStore((s) => s.displaySignal);
  const skipInitialDisplay = useRef(true);
  useEffect(() => {
    if (skipInitialDisplay.current) {
      skipInitialDisplay.current = false;
      return;
    }
    if (!displaySignal) return;
    const page = Number(displaySignal.target);
    if (Number.isFinite(page) && page >= 1) {
      setPageNum(Math.min(Math.max(page, 1), pageCount || page));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displaySignal]);

  // Tap zones, Kindle-app style: left 30% = previous page, right 30% = next
  // page, middle 40% = show/hide header+controls. Swipe (above) still works
  // in parallel — this is a reinforcement, not a replacement.
  function handleTap(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.3) goPrev();
    else if (x > rect.width * 0.7) goNext();
    else toggleChrome();
  }

  return (
    <div
      {...swipeHandlers}
      onClick={handleTap}
      className="reader-surface flex h-full w-full items-start justify-center overflow-auto"
    >
      <canvas ref={canvasRef} className="pdf-canvas max-w-full" />
    </div>
  );
}
