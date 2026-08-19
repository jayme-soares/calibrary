import { Link } from 'react-router-dom';
import { useReaderStore } from '../../stores/readerStore';

interface ReaderHeaderProps {
  title: string;
  author: string;
}

export function ReaderHeader({ title, author }: ReaderHeaderProps) {
  const chromeVisible = useReaderStore((s) => s.chromeVisible);

  return (
    <header
      data-hidden={!chromeVisible}
      className="reader-chrome absolute left-0 right-0 top-0 z-10 flex items-center gap-3 border-b border-[var(--reader-border)] bg-[var(--reader-bg)]/95 px-3 py-2 backdrop-blur"
    >
      <Link
        to="/library"
        aria-label="Back to library"
        className="touch-target flex items-center justify-center text-xl"
      >
        ←
      </Link>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        <p className="truncate text-xs text-[var(--reader-muted)]">{author}</p>
      </div>
    </header>
  );
}
