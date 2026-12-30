'use client';

import { createContext, useContext, useLayoutEffect, useState, type PropsWithChildren } from 'react';
import { cn } from '@/lib/utils';

// True inside a region that already announces the load, so nested skeletons (a lazy view's placeholder inside a
// page skeleton, a page skeleton inside the session placeholder) neither announce it again nor wait a second time
const InsideLoadingRegion = createContext(false);

// A page goes through several placeholders of the same shape (session restore, route, session check, first fetch): each
// takes over from the one before without fading in again, which would blank the screen between two of them
let onScreen = 0;
let lastGoneAt = -Infinity;
const TAKE_OVER_MS = 150;
const takesOver = () => onScreen > 0 || performance.now() - lastGoneAt < TAKE_OVER_MS;

interface LoadingRegionProps extends PropsWithChildren {
  /** What is loading, read to screen readers once, e.g. "Chargement des utilisateurs" */
  label: string;
  className?: string;
  /**
   * Shown at once, without the fade-in: for a placeholder that takes over from another one already on screen (a DAO
   * view's, after the page skeleton), where the delay would blank that part of the page for a moment
   */
  immediate?: boolean;
}

/**
 * The one wrapper every loading state goes through: announces the load politely, marks the region busy, and fades
 * the skeleton in after a short delay so a fast load shows nothing rather than a flash.
 */
export function LoadingRegion({ label, className, immediate = false, children }: LoadingRegionProps) {
  const nested = useContext(InsideLoadingRegion);
  const [instant] = useState(() => immediate || (typeof window !== 'undefined' && takesOver()));
  useLayoutEffect(() => {
    onScreen += 1;
    return () => {
      onScreen -= 1;
      lastGoneAt = performance.now();
    };
  }, []);

  if (nested) return <div className={className}>{children}</div>;

  return (
    <InsideLoadingRegion.Provider value={true}>
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={cn(!instant && 'animate-skeleton-reveal motion-reduce:animate-none', className)}
      >
        {children}
        {/* last: before the first block, the stack's spacing (space-y) counted it and pushed the skeleton 24 px down */}
        <span className="sr-only">{label}</span>
      </div>
    </InsideLoadingRegion.Provider>
  );
}

/** For a placeholder that announces the load itself: skeletons inside it stay silent */
export function LoadingRegionScope({ children }: PropsWithChildren) {
  return <InsideLoadingRegion.Provider value={true}>{children}</InsideLoadingRegion.Provider>;
}
