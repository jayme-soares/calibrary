import { useMemo } from 'react';
import { useLibraryStore } from '../stores/libraryStore';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useBooksInfinite } from '../hooks/useCalibreAPI';
import { SearchBar } from '../components/library/SearchBar';
import { BookGrid } from '../components/library/BookGrid';

export function LibraryPage() {
  const { search, setSearch } = useLibraryStore();
  const debouncedSearch = useDebouncedValue(search, 300);

  const { data, isLoading, isError, error, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } =
    useBooksInfinite(debouncedSearch);

  const books = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);

  if (isError) {
    return (
      <div>
        <SearchBar value={search} onChange={setSearch} />
        <div className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-red-700">
            Couldn't load your library: {error instanceof Error ? error.message : 'unknown error'}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="touch-target rounded-md border border-[var(--reader-border)] px-4 py-2 font-medium hover:bg-[var(--reader-border)]/40"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <SearchBar value={search} onChange={setSearch} />
      <BookGrid
        books={books}
        isLoading={isLoading}
        isFetchingNextPage={isFetchingNextPage}
        hasNextPage={!!hasNextPage}
        onLoadMore={() => void fetchNextPage()}
      />
    </div>
  );
}
