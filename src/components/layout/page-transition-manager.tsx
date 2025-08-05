'use client';

import { usePathname } from 'next/navigation';
import { useLoadingStore } from '@/stores/loading-store';
import { useEffect } from 'react';
import { PageLoader } from './page-loader';

export function PageTransitionManager({ children }: { children: React.ReactNode }) {
  const { stopLoading } = useLoadingStore();
  const pathname = usePathname();

  useEffect(() => {
    stopLoading();
  }, [pathname, stopLoading]);

  return (
    <>
      <PageLoader />
      {children}
    </>
  );
}
