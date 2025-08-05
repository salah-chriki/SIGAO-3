'use client';

import { useLoadingStore } from '@/stores/loading-store';
import { cn } from '@/lib/utils';

export function PageLoader() {
  const { isLoading } = useLoadingStore();

  return (
    <div
      className={cn(
        'fixed top-0 left-0 right-0 h-1 z-50 bg-primary/20 overflow-x-hidden',
        isLoading ? 'block' : 'hidden'
      )}
    >
      <div
        className={cn(
          'h-full w-full bg-primary',
          'animate-page-loader'
        )}
      />
    </div>
  );
}
