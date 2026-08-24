import { useState } from 'react';
import { NavLink } from 'react-router-dom';

const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-md px-3 py-3 text-base font-medium touch-target ${
    isActive
      ? 'bg-[var(--reader-text)] text-[var(--reader-bg)]'
      : 'text-[var(--reader-text)] hover:bg-[var(--reader-border)]/40'
  }`;

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="flex items-center justify-between border-b border-[var(--reader-border)] p-3 md:hidden">
      <span className="text-lg font-semibold">📚 Calibrary</span>
      <button
        type="button"
        aria-label="Toggle menu"
        aria-expanded={menuOpen}
        className="touch-target flex items-center justify-center rounded-md text-2xl leading-none"
        onClick={() => setMenuOpen((v) => !v)}
      >
        {menuOpen ? '✕' : '☰'}
      </button>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="absolute left-0 right-0 top-[57px] z-20 flex flex-col gap-1 border-b border-[var(--reader-border)] bg-[var(--reader-bg)] p-3 shadow-md"
        >
          <NavLink to="/library" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
            Library
          </NavLink>
          <NavLink to="/explore" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
            Explore
          </NavLink>
          <NavLink to="/setup" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
            Settings
          </NavLink>
        </nav>
      )}
    </header>
  );
}
