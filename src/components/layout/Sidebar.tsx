import { NavLink } from 'react-router-dom';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-md px-3 py-2 text-sm font-medium touch-target flex items-center ${
    isActive
      ? 'bg-[var(--reader-text)] text-[var(--reader-bg)]'
      : 'text-[var(--reader-text)] hover:bg-[var(--reader-border)]/40'
  }`;

export function Sidebar() {
  return (
    <nav
      aria-label="Main navigation"
      className="hidden md:flex md:w-56 md:flex-col md:gap-1 md:border-r md:border-[var(--reader-border)] md:p-4"
    >
      <div className="mb-4 px-3 text-lg font-semibold">📚 Calibrary</div>
      <NavLink to="/library" className={linkClass}>
        Library
      </NavLink>
      <NavLink to="/explore" className={linkClass}>
        Explore
      </NavLink>
      <NavLink to="/setup" className={linkClass}>
        Settings
      </NavLink>
    </nav>
  );
}
