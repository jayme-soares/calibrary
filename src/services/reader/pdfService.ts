import * as pdfjsLib from 'pdfjs-dist';

/**
 * Worker setup via Vite's `?url`/`import.meta.url` pattern — the common
 * failure mode (flagged in the plan) is the worker resolving to the wrong
 * path in a production build vs dev, which this pattern avoids because Vite
 * rewrites the URL correctly for both. Verify with `vite build && vite
 * preview`, not just `vite dev` — this class of bug often only surfaces
 * post-build.
 */
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

/**
 * Returns the loading task itself (not just its resolved `.promise`) because
 * `destroy()` — used to cancel/free the document on unmount — lives on
 * PDFDocumentLoadingTask, not on the resolved PDFDocumentProxy.
 */
export function getPdfLoadingTask(arrayBuffer: ArrayBuffer) {
  return pdfjsLib.getDocument({ data: arrayBuffer });
}

export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
