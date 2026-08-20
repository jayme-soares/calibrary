import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import type { Book, BookFormat } from '../services/calibre/types';
import { useBookDetail } from '../hooks/useCalibreAPI';
import { useReaderStore } from '../stores/readerStore';
import {
  downloadAndCacheBook,
  getCachedBook,
} from '../services/storage/bookCacheService';
import { getProgress, recordHistory } from '../services/reader/progressService';
import { EpubViewer } from '../components/reader/EpubViewer';
import { PdfViewer } from '../components/reader/PdfViewer';
import { ReaderHeader } from '../components/reader/ReaderHeader';
import { ReaderControls } from '../components/reader/ReaderControls';
import { ProgressBar } from '../components/reader/ProgressBar';

type LoadState =
  | { status: 'loading' }
  | { status: 'downloading'; percent: number }
  | { status: 'ready'; blob: Blob; initialPosition: string | null }
  | { status: 'error'; message: string };

export function ReaderPage() {
  const { bookId, format } = useParams<{ bookId: string; format: BookFormat }>();
  const location = useLocation();
  // Primary source of title/author/cover: passed via router state by
  // BookCard when opened from the library grid. Real Calibre Web has no
  // confirmed single-book lookup endpoint, so useBookDetail below is only a
  // best-effort fallback for a bare deep link (e.g. from history) where
  // this state isn't available — see opdsCalibreClient.getBookDetail.
  const bookFromNav = (location.state as { book?: Book } | null)?.book;
  const { data: fetchedDetail } = useBookDetail(bookFromNav ? undefined : bookId);
  const detail = bookFromNav ?? fetchedDetail;
  const openBook = useReaderStore((s) => s.openBook);

  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    if (!bookId || !format) return;
    openBook(bookId, format);
    setState({ status: 'loading' });

    let cancelled = false;
    (async () => {
      try {
        const cached = await getCachedBook(bookId, format);
        const progress = await getProgress(bookId, format);

        let blob: Blob;
        if (cached) {
          blob = cached.blob;
        } else {
          blob = await downloadAndCacheBook(
            bookId,
            format,
            (percent) => {
              if (!cancelled) setState({ status: 'downloading', percent });
            },
            bookFromNav?.downloadUrls?.[format]
          );
        }
        if (cancelled) return;
        setState({ status: 'ready', blob, initialPosition: progress?.position ?? null });
      } catch (err) {
        if (!cancelled) {
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Failed to load book.',
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, format, openBook, bookFromNav]);

  // Record this open in the last-5 history once we have both metadata and content.
  useEffect(() => {
    if (!bookId || !format || !detail || state.status !== 'ready') return;
    void recordHistory({
      bookId,
      format,
      title: detail.title,
      coverUrl: detail.coverUrl,
    });
  }, [bookId, format, detail, state.status]);

  if (!bookId || !format) {
    return <p className="p-8 text-center">Invalid reader URL.</p>;
  }

  return (
    <div className="relative h-screen w-full overflow-hidden">
      <ReaderHeader
        title={detail?.title ?? 'Loading…'}
        author={detail?.authors.join(', ') ?? ''}
      />

      {state.status === 'loading' && (
        <div className="flex h-full items-center justify-center">
          <p className="text-[var(--reader-muted)]">Loading…</p>
        </div>
      )}

      {state.status === 'downloading' && (
        <div className="flex h-full flex-col items-center justify-center gap-2">
          <p className="text-[var(--reader-muted)]">Downloading book… {state.percent}%</p>
          <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[var(--reader-border)]">
            <div
              className="h-full bg-[var(--reader-text)] transition-all"
              style={{ width: `${state.percent}%` }}
            />
          </div>
        </div>
      )}

      {state.status === 'error' && (
        <div className="flex h-full items-center justify-center p-8 text-center">
          <p className="text-red-700">{state.message}</p>
        </div>
      )}

      {state.status === 'ready' &&
        (format === 'epub' ? (
          <EpubViewer bookId={bookId} fileBlob={state.blob} initialCfi={state.initialPosition} />
        ) : (
          <PdfViewer
            bookId={bookId}
            fileBlob={state.blob}
            initialPage={state.initialPosition ? Number(state.initialPosition) : null}
          />
        ))}

      <ReaderControls />
      <ProgressBar />
    </div>
  );
}
