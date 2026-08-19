import { useEffect, useRef } from 'react';
import type { Book } from '../../services/calibre/types';
import { BookCard } from './BookCard';

interface BookGridProps {
  books: Book[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  onLoadMore: () => void;
}

export function BookGrid({
  books,
  isLoading,
  isFetchingNextPage,
  hasNextPage,
  onLoadMore,
}: BookGridProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Infinite-scroll: observe a sentinel at the bottom of the grid and load
  // the next page when it enters the viewport (works for both mobile scroll
  // and desktop mouse-wheel scroll).
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) {
          onLoadMore();
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="aspect-[2/3] animate-pulse rounded-lg bg-[var(--reader-border)]/40"
          />
        ))}
      </div>
    );
  }

  if (books.length === 0) {
    return <p className="p-8 text-center text-[var(--reader-muted)]">No books found.</p>;
  }

  return (
    <div className="p-4">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {books.map((book) => (
          <BookCard key={book.id} book={book} />
        ))}
      </div>
      <div ref={sentinelRef} className="h-1" />
      {isFetchingNextPage && (
        <p className="py-4 text-center text-sm text-[var(--reader-muted)]">Loading more…</p>
      )}
    </div>
  );
}
