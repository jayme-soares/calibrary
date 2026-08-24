import { useReaderStore, type TocItem } from '../../stores/readerStore';
import { Drawer } from './Drawer';

interface TocPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Chapter index, built from whatever the current viewer extracted:
 * EpubViewer populates readerStore.toc from epub.js's own
 * book.loaded.navigation (the EPUB's real nav/ncx document — no manual text
 * parsing needed), PdfViewer from pdf.js's getOutline() when the PDF has
 * bookmarks. Tapping an item fires requestDisplay(target); the owning
 * viewer interprets `target` (href for epub, page number for pdf) and
 * navigates — see readerStore.TocItem's comment.
 */
export function TocPanel({ open, onClose }: TocPanelProps) {
  const toc = useReaderStore((s) => s.toc);
  const requestDisplay = useReaderStore((s) => s.requestDisplay);

  function goTo(target: string) {
    requestDisplay(target);
    onClose();
  }

  return (
    <Drawer open={open} onClose={onClose} title="Chapters">
      {toc.length === 0 ? (
        <p className="p-4 text-sm text-[var(--reader-muted)]">
          No chapter index available for this book.
        </p>
      ) : (
        <TocList items={toc} onSelect={goTo} depth={0} />
      )}
    </Drawer>
  );
}

function TocList({
  items,
  onSelect,
  depth,
}: {
  items: TocItem[];
  onSelect: (target: string) => void;
  depth: number;
}) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onSelect(item.target)}
            style={{ paddingLeft: `${1 + depth * 1}rem` }}
            className="touch-target w-full py-2.5 pr-4 text-left text-sm hover:bg-[var(--reader-border)]/30"
          >
            {item.label}
          </button>
          {item.subitems && item.subitems.length > 0 && (
            <TocList items={item.subitems} onSelect={onSelect} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}
