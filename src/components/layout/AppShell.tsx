import type { ReactNode } from 'react';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

/**
 * Responsive shell: hamburger + top header on mobile (<768px), persistent
 * sidebar on desktop (>=768px). Used by every page except the reader, which
 * mounts its own full-bleed chrome (ReaderHeader/ReaderControls) so reading
 * gets maximum screen area.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Header />
      <Sidebar />
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
