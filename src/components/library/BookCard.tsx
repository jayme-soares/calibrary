import { Link } from 'react-router-dom';
import type { Book } from '../../services/calibre/types';
import { StatusBadge } from './StatusBadge';
import { useAuthenticatedImageUrl } from '../../hooks/useAuthenticatedImageUrl';

export function BookCard({ book }: { book: Book }) {
  const primaryFormat = book.formats[0];
  const coverSrc = useAuthenticatedImageUrl(book.coverUrl);

  return (
    <Link
      to={`/reader/${book.id}/${primaryFormat}`}
      // Passed so ReaderPage/ReaderHeader can show title/author/cover
      // immediately without a separate detail fetch — real Calibre Web has
      // no confirmed single-book lookup endpoint (see opdsCalibreClient),
      // so this is the primary path, not just an optimization.
      state={{ book }}
      className="group flex flex-col overflow-hidden rounded-lg border border-[var(--reader-border)] transition hover:shadow-md"
    >
      <div className="aspect-[2/3] w-full overflow-hidden bg-[var(--reader-border)]/30">
        {coverSrc && (
          <img
            src={coverSrc}
            alt={`Cover of ${book.title}`}
            loading="lazy"
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        )}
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
