import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { RequireConnection } from './components/layout/RequireConnection';
import { ReaderErrorBoundary } from './components/reader/ReaderErrorBoundary';
import { SetupPage } from './pages/SetupPage';
import { LibraryPage } from './pages/LibraryPage';
import { ExplorePage } from './pages/ExplorePage';

// epub.js and pdf.js together make up the bulk of the app's JS weight, and
// Setup/Library never need them — lazy-loading the reader route keeps the
// initial bundle (and first paint) light, fetching those libraries only when
// the user actually opens a book. See the spec's <500KB-gzip-ideally budget
// and the plan's "Lazy loading" performance requirement.
const ReaderPage = lazy(() =>
  import('./pages/ReaderPage').then((m) => ({ default: m.ReaderPage }))
);

function ReaderFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-[var(--reader-bg)] text-[var(--reader-muted)]">
      Loading reader…
    </div>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/library" replace /> },
  {
    path: '/setup',
    element: (
      <AppShell>
        <SetupPage />
      </AppShell>
    ),
  },
  {
    path: '/library',
    element: (
      <RequireConnection>
        <AppShell>
          <LibraryPage />
        </AppShell>
      </RequireConnection>
    ),
  },
  {
    path: '/explore',
    element: (
      <RequireConnection>
        <AppShell>
          <ExplorePage />
        </AppShell>
      </RequireConnection>
    ),
  },
  {
    path: '/reader/:bookId/:format',
    element: (
      <RequireConnection>
        <ReaderErrorBoundary>
          <Suspense fallback={<ReaderFallback />}>
            <ReaderPage />
          </Suspense>
        </ReaderErrorBoundary>
      </RequireConnection>
    ),
  },
]);
