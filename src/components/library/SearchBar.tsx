interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <div className="p-4 pb-0">
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search by title, author, or series…"
        aria-label="Search library"
        className="touch-target w-full rounded-md border border-[var(--reader-border)] bg-transparent px-3 py-2"
      />
    </div>
  );
}
