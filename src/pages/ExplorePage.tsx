import { useMemo, useState } from 'react';
import { useCatalogInfinite } from '../hooks/useCalibreAPI';
import { BookGrid } from '../components/library/BookGrid';

interface Level {
  title: string;
  href: string | undefined;
}

const ROOT_LEVEL: Level = { title: 'Explore', href: undefined };

/**
 * Browse the server's real catalog structure (Authors/Series/Categories/...
 * — whatever Calibre Web actually exposes under /opds/, or the mock
 * equivalent, see ICalibreClient.getCatalog) one level at a time, with a
 * breadcrumb trail rather than deep-linkable routes — OPDS hrefs are opaque
 * by nature, so there's no meaningful URL to encode a given level as.
 */
export function ExplorePage() {
  const [stack, setStack] = useState<Level[]>([ROOT_LEVEL]);
  const current = stack[stack.length - 1];

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } = useCatalogInfinite(
    current.href
  );

  const navigation = data?.pages[0]?.navigation ?? [];
  const books = useMemo(
    () => data?.pages.flatMap((p) => p.books?.items ?? []) ?? [],
    [data]
  );

  function enter(title: string, href: string) {
    setStack((s) => [...s, { title, href }]);
  }

  function jumpTo(index: number) {
    setStack((s) => s.slice(0, index + 1));
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--reader-border)] px-4 py-3 text-sm">
        {stack.map((level, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <span className="text-[var(--reader-muted)]">/</span>}
            <button
              type="button"
              onClick={() => jumpTo(i)}
              disabled={i === stack.length - 1}
              className="touch-target rounded-md px-1.5 py-1 font-medium disabled:opacity-100 enabled:text-[var(--reader-muted)] enabled:hover:bg-[var(--reader-border)]/40"
            >
              {level.title}
            </button>
          </span>
        ))}
      </div>

      {isLoading && (
        <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[2/3] animate-pulse rounded-lg bg-[var(--reader-border)]/40"
            />
          ))}
        </div>
      )}

      {!isLoading && navigation.length > 0 && (
        <ul className="divide-y divide-[var(--reader-border)]">
          {navigation.map((item) => (
            <li key={item.href}>
              <button
                type="button"
                onClick={() => enter(item.title, item.href)}
                className="touch-target flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-[var(--reader-border)]/30"
              >
                {item.title}
                <span className="text-[var(--reader-muted)]">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!isLoading && navigation.length === 0 && (
        <BookGrid
          books={books}
          isLoading={false}
          isFetchingNextPage={isFetchingNextPage}
          hasNextPage={!!hasNextPage}
          onLoadMore={() => void fetchNextPage()}
        />
      )}
    </div>
  );
}
