import type { ReadingStatus } from '../../services/calibre/types';

const LABELS: Record<ReadingStatus, string> = {
  unread: 'Not started',
  reading: 'Reading now',
  read: 'Read',
};

const STYLES: Record<ReadingStatus, string> = {
  unread: 'bg-[var(--reader-border)]/50 text-[var(--reader-muted)]',
  reading: 'bg-amber-200 text-amber-900',
  read: 'bg-green-200 text-green-900',
};

export function StatusBadge({ status }: { status: ReadingStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLES[status]}`}>
      {LABELS[status]}
    </span>
  );
}
