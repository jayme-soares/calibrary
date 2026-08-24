import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import type { Book } from '../../services/calibre/types';
import { StatusBadge } from './StatusBadge';
import { useAuthenticatedImageUrl } from '../../hooks/useAuthenticatedImageUrl';
import { useCachedBookIds, CACHED_BOOK_IDS_QUERY_KEY } from '../../hooks/useCachedBookIds';
import { downloadAndCacheBook, evictCachedBook } from '../../services/storage/bookCacheService';
import { progressKey } from '../../services/storage/db';

/** How long the "tap again to remove" confirmation stays armed before resetting. */
const REMOVE_CONFIRM_MS = 3000;

export function BookCard({ book }: { book: Book }) {
  const primaryFormat = book.formats[0];
  const coverSrc = useAuthenticatedImageUrl(book.coverUrl);
  const queryClient = useQueryClient();
  const { data: cachedIds } = useCachedBookIds();

  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cacheKey = progressKey(book.id, primaryFormat);
  const isCached = cachedIds?.has(cacheKey) ?? false;

  function invalidateCachedIds() {
    void queryClient.invalidateQueries({ queryKey: CACHED_BOOK_IDS_QUERY_KEY });
  }

  async function handleDownload(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (downloadPercent !== null) return; // already in flight
    setDownloadPercent(0);
    try {
      await downloadAndCacheBook(
        book.id,
        primaryFormat,
        (percent) => setDownloadPercent(percent),
        book.downloadUrls?.[primaryFormat]
      );
      invalidateCachedIds();
    } catch {
      // Non-fatal: card just falls back to the download-affordance state —
      // the user can retry the tap.
    } finally {
      setDownloadPercent(null);
    }
  }

  function handleRemoveTap(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirmRemove) {
      setConfirmRemove(true);
      confirmTimeoutRef.current = setTimeout(() => setConfirmRemove(false), REMOVE_CONFIRM_MS);
      return;
    }
    if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    setConfirmRemove(false);
    void evictCachedBook(book.id, primaryFormat).then(invalidateCachedIds);
  }

  return (
    <Link
      to={`/reader/${book.id}/${primaryFormat}`}
      // Passed so ReaderPage/ReaderHeader can show title/author/cover
      // immediately without a separate detail fetch — real Calibre Web has
      // no confirmed single-book lookup endpoint (see opdsCalibreClient),
      // so this is the primary path, not just an optimization.
      state={{ book }}
      className="group relative flex flex-col overflow-hidden rounded-lg border border-[var(--reader-border)] transition hover:shadow-md"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[var(--reader-border)]/30">
        {coverSrc && (
          <img
            src={coverSrc}
            alt={`Cover of ${book.title}`}
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        )}

        {/* Offline download/remove — never navigates to the reader, and
            removing here only ever touches this device's IndexedDB cache
            (bookCacheService.evictCachedBook), never the Calibre server. */}
        <div className="absolute right-1.5 top-1.5">
          {downloadPercent !== null ? (
            <span
              className="touch-target flex items-center justify-center rounded-full bg-black/70 text-[10px] font-semibold text-white"
              aria-label={`Downloading ${downloadPercent}%`}
            >
              {downloadPercent}%
            </span>
          ) : isCached ? (
            <button
              type="button"
              onClick={handleRemoveTap}
              aria-label={confirmRemove ? 'Tap again to remove offline copy' : 'Downloaded — tap to remove offline copy'}
              title="Remove só a cópia local — continua na sua biblioteca Calibre"
              className={`touch-target flex items-center justify-center rounded-full text-sm backdrop-blur ${
                confirmRemove ? 'bg-red-600 text-white' : 'bg-black/70 text-white'
              }`}
            >
              {confirmRemove ? '🗑' : '✓'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownload}
              aria-label="Download for offline reading"
              className="touch-target flex items-center justify-center rounded-full bg-black/70 text-sm text-white backdrop-blur"
            >
              ⬇
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold">{book.title}</h3>
        <p className="text-xs text-[var(--reader-muted)]">{book.authors.join(', ')}</p>
        {book.rating && (
          <p className="text-xs" aria-label={`Rating ${book.rating} of 5`}>
            {'★'.repeat(book.rating)}
            <span className="text-[var(--reader-border)]">{'★'.repeat(5 - book.rating)}</span>
          </p>
        )}
        <div className="mt-auto flex items-center justify-between pt-1">
          <StatusBadge status={book.readingStatus} />
          <span className="text-[10px] uppercase text-[var(--reader-muted)]">
            {book.formats.join(' / ')}
          </span>
        </div>
      </div>
    </Link>
  );
}
