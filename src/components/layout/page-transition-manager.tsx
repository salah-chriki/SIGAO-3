'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useLoadingStore } from '@/stores/loading-store';
import { Suspense, useEffect } from 'react';
import { PageLoader } from './page-loader';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';

/**
 * Ends the top bar once the URL has changed. The query counts too: "/daos" → "/daos?vue=etapes" is a navigation
 * (watching the path alone left the bar running forever on such links).
 */
function RouteChangeListener() {
  const stopLoading = useLoadingStore(s => s.stopLoading);
  const pathname = usePathname();
  const search = useSearchParams()?.toString();

  useEffect(() => {
    stopLoading();
  }, [pathname, search, stopLoading]);

  return null;
}

export function PageTransitionManager({ children }: { children: React.ReactNode }) {
  const isLoggingOut = useLoadingStore(s => s.isLoggingOut);
  const logoutLabel = useLoadingStore(s => s.logoutLabel);

  return (
    <>
      <PageLoader />
      {/* useSearchParams needs its own boundary, or every page would render on the client only */}
      <Suspense fallback={null}>
        <RouteChangeListener />
      </Suspense>
      {children}
      {/* Opaque at once: the page under it falls back to its skeletons as the stores are cleared */}
      {isLoggingOut && (
        <div className="fixed inset-0 z-[100] bg-background">
          <SplashSkeleton label={logoutLabel} />
        </div>
      )}
    </>
  );
}
