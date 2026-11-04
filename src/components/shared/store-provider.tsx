'use client';

import { useEffect, type PropsWithChildren, useState } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { LoadingRegionScope, skeletonForPath } from '@/components/ui/loading-skeletons';
import { APP_MAIN_FRAME } from '@/lib/page-frames';

// A quick restore (or no session at all, on /login) never shows the placeholder, so it doesn't flash
const SHOW_PLACEHOLDER_AFTER_MS = 200;
// Past this the restore is slow enough that the user needs to be told it is still working
const SLOW_NOTICE_AFTER_MS = 5000;

/**
 * Shown while the session is restored, until the user is validated. That is one request, but it can queue behind
 * other work on a busy server, so the page shows its frame and a skeleton instead of a blank screen, and says so
 * when it's slow.
 */
function SessionRestorePlaceholder() {
  const [visible, setVisible] = useState(false);
  const [slow, setSlow] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const showTimer = setTimeout(() => setVisible(true), SHOW_PLACEHOLDER_AFTER_MS);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_NOTICE_AFTER_MS);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(slowTimer);
    };
  }, []);

  // No segment layout has mounted yet, so the frame the route's skeleton expects is drawn here
  const { frame, render } = skeletonForPath(pathname);

  if (!visible) return null;

  const notice = (
    <div role="status" aria-live="polite" className="px-4 pt-4 text-sm text-muted-foreground md:px-8">
      {slow ? (
        'Le chargement prend plus de temps que prévu, merci de patienter…'
      ) : (
        <span className="sr-only">Chargement de votre session…</span>
      )}
    </div>
  );
  // The notice announces the load, so the page skeleton under it stays silent
  const skeleton = (
    <LoadingRegionScope>{frame === 'main' ? <div className={APP_MAIN_FRAME}>{render()}</div> : render()}</LoadingRegionScope>
  );

  if (frame === 'standalone') {
    return (
      <div aria-busy="true">
        {notice}
        {skeleton}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background" aria-busy="true">
      <div className="flex h-16 items-center border-b bg-card px-4 sm:px-6">
        <Image src="/images/onssa.png" alt="ONSSA" width={110} height={110} className="object-contain" priority />
      </div>
      {notice}
      {skeleton}
    </div>
  );
}

export function StoreProvider({ children }: PropsWithChildren) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const initializeAuth = async () => {
      // Rehydrate persisted state (token)
      await useAuthStore.persist.rehydrate();
      // Restore session: the app renders once the user is validated, while the start-up datasets keep loading
      // (pages show their own loading states for those); a failed restore lands here with no session
      await useAuthStore.getState().restoreSession({ onReady: () => setIsHydrated(true) });
      setIsHydrated(true);
    };

    initializeAuth();
  }, []);

  if (!isHydrated) {
    return <SessionRestorePlaceholder />;
  }

  return <>{children}</>;
}
