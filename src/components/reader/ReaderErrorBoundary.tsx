import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Wraps the actual EPUB/PDF viewer. Epub.js and pdf.js are third-party
 * libraries doing imperative, iframe/canvas-level work outside React's
 * normal render cycle — an internal error from either (confirmed live: a
 * premature rendition.next() call threw from inside epub.js itself and
 * took the entire app down with React's default "Unexpected Application
 * Error!" screen, no way back without a manual URL edit) must not be able
 * to crash the whole app. This is the boundary of last resort; fixing the
 * actual root cause (see EpubViewer's renditionReadyRef) is still the
 * right first move for any *known* failure mode — this exists for
 * whatever's still unknown.
 */
export class ReaderErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ReaderErrorBoundary] caught:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-4 bg-[var(--reader-bg)] p-8 text-center">
          <p className="text-red-700">
            Something went wrong displaying this book. Your reading progress up to the last page
            you were on is still saved.
          </p>
          <Link
            to="/library"
            className="touch-target rounded-md border border-[var(--reader-border)] px-4 py-2 font-medium hover:bg-[var(--reader-border)]/40"
          >
            ← Back to Library
          </Link>
        </div>
      );
    }
    return this.props.children;
  }
}
