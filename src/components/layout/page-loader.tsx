'use client';

import { useEffect, useRef, useState } from 'react';
import { useLoadingStore } from '@/stores/loading-store';
import { cn } from '@/lib/utils';

/** A navigation that ends sooner never shows the bar (no flash on instant client-side routes) */
const SHOW_DELAY_MS = 120;
/** How often the bar creeps forward while the page loads */
const TRICKLE_MS = 300;
/** It never reaches the end on its own: the last stretch is the page actually arriving */
const TRICKLE_CEILING = 90;
/** A navigation that never reports back (aborted, failed) is closed after this long, so the bar can't hang */
const SAFETY_TIMEOUT_MS = 15_000;
/** Time to fill to 100 %, then to fade out */
const FINISH_MS = 200;
const FADE_MS = 300;

type Phase = 'idle' | 'running' | 'finishing';

/**
 * The thin bar at the top of the screen while a page loads: it fills quickly at first, slows as it nears the end,
 * completes when the new page is in, then fades out. Driven by the loading store (TransitionLink starts it, the
 * route change ends it).
 */
export function PageLoader() {
  const isLoading = useLoadingStore(s => s.isLoading);
  const stopLoading = useLoadingStore(s => s.stopLoading);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  /** Whether the bar was shown for the current load (a load shorter than the delay ends without it) */
  const shown = useRef(false);

  // Start: appear after a short delay, then trickle towards the ceiling, each step smaller than the last
  useEffect(() => {
    if (!isLoading) return;
    let trickle: ReturnType<typeof setInterval> | undefined;
    const show = setTimeout(() => {
      shown.current = true;
      setProgress(15);
      setPhase('running');
      trickle = setInterval(() => {
        setProgress(p => p + Math.max(0.5, (TRICKLE_CEILING - p) * 0.12));
      }, TRICKLE_MS);
    }, SHOW_DELAY_MS);
    const safety = setTimeout(stopLoading, SAFETY_TIMEOUT_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(safety);
      if (trickle) clearInterval(trickle);
    };
  }, [isLoading, stopLoading]);

  // End: if the bar is showing, fill it, then fade it out and reset
  useEffect(() => {
    if (isLoading || !shown.current) return;
    shown.current = false;
    setProgress(100);
    setPhase('finishing');
    const reset = setTimeout(() => {
      setPhase('idle');
      setProgress(0);
    }, FINISH_MS + FADE_MS);
    return () => clearTimeout(reset);
  }, [isLoading]);

  const visible = phase !== 'idle';

  return (
    <div
      role="progressbar"
      aria-label="Chargement de la page"
      aria-hidden={!visible}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={visible ? Math.round(Math.min(progress, 100)) : undefined}
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] transition-opacity ease-out',
        visible ? 'opacity-100' : 'opacity-0'
      )}
      style={{
        transitionDuration: `${FADE_MS}ms`,
        transitionDelay: phase === 'finishing' ? `${FINISH_MS}ms` : '0ms',
      }}
    >
      <div
        className={cn(
          'relative h-full origin-left bg-primary',
          // No width animation when resetting to 0, so the next load starts from the left, not backwards
          phase === 'idle' ? 'transition-none' : 'transition-[width] ease-out motion-reduce:transition-none'
        )}
        style={{
          width: `${Math.min(progress, 100)}%`,
          transitionDuration: phase === 'finishing' ? `${FINISH_MS}ms` : `${TRICKLE_MS}ms`,
        }}
      >
        {/* The bright tip, so a slow load still reads as moving. design-token-ignore: a see-through fade needs alpha */}
        <span className="absolute right-0 top-0 h-full w-24 bg-gradient-to-r from-transparent to-primary-foreground/50 motion-reduce:hidden" />
      </div>
    </div>
  );
}
