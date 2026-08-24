import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { router } from '../router';

/**
 * Native Android's hardware/gesture back button. `router.tsx` builds the
 * app's router with `createBrowserRouter` (a plain, non-component data
 * router object), so — unlike a component nested inside <RouterProvider> —
 * this hook can't use `useLocation`/`useNavigate`; it reads the router's own
 * imperative state (`router.state.location`) and calls `router.navigate(...)`
 * directly instead.
 *
 * Only wired up on native Android — on web/desktop the browser's own back
 * button already does the right thing, and Capacitor's App plugin has
 * nothing to listen to there anyway.
 */
export function useAndroidBackButton(): void {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const sub = CapacitorApp.addListener('backButton', () => {
      const path = router.state.location.pathname;

      if (path.startsWith('/reader/')) {
        // Requirement: back from the reader always goes to the library
        // home, not wherever browser history happens to have next.
        void router.navigate('/library');
        return;
      }

      if (path === '/library') {
        // Back on the library "home" screen exits the app — standard
        // Android convention for a stack root.
        void CapacitorApp.exitApp();
        return;
      }

      // Anywhere else (e.g. /setup): normal back-navigation if there's
      // somewhere to go, otherwise fall back to exiting.
      if (window.history.length > 1) {
        router.navigate(-1);
      } else {
        void CapacitorApp.exitApp();
      }
    });

    return () => {
      void sub.then((handle) => handle.remove());
    };
  }, []);
}
