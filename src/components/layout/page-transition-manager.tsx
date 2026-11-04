'use client';

import { usePathname } from 'next/navigation';
import { useLoadingStore } from '@/stores/loading-store';
import { useEffect } from 'react';
import { PageLoader } from './page-loader';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';

export function PageTransitionManager({ children }: { children: React.ReactNode }) {
  const { stopLoading, isLoggingOut } = useLoadingStore();
  const pathname = usePathname();

  useEffect(() => {
    stopLoading();
  }, [pathname, stopLoading]);

  return (
    <>
      <PageLoader />
      {children}
      {/* Opaque at once: the page under it falls back to its skeletons as the stores are cleared */}
      {isLoggingOut && (
        <div className="fixed inset-0 z-[100] bg-background">
          <SplashSkeleton label="Déconnexion en cours" />
        </div>
      )}
    </>
  );
}
