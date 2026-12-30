'use client';

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

const PendingSkeletons = createContext<(() => () => void) | null>(null);

/** Called by every Skeleton: while one is mounted, the gate around it stays closed */
export function usePendingSkeleton() {
  const register = useContext(PendingSkeletons);
  useLayoutEffect(() => register?.(), [register]);
}

/**
 * One skeleton for a page made of parts that load on their own (a dashboard's alerts, inbox and follow-up): `skeleton`,
 * the page's, stays until no part shows a placeholder any more, then the whole page appears at once. The parts are
 * mounted from the start, hidden, so they load in parallel. The gate opens once: a part that reloads later (another
 * filter) shows its own placeholder in place.
 */
export function LoadingGate({ skeleton, children }: { skeleton: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pending = useRef(0);

  // After the commit's own unmounts and mounts: a placeholder that gives way to another one doesn't open the gate
  const check = useCallback(() => {
    queueMicrotask(() => {
      if (pending.current === 0) setOpen(true);
    });
  }, []);
  const register = useCallback(() => {
    pending.current += 1;
    return () => {
      pending.current -= 1;
      check();
    };
  }, [check]);

  useLayoutEffect(check, [check]);
  // What measured itself while hidden (tables that fit the window, charts) measures again
  useLayoutEffect(() => {
    if (open) window.dispatchEvent(new Event('resize'));
  }, [open]);

  const context = useMemo(() => (open ? null : register), [open, register]);
  return (
    <>
      {!open && skeleton}
      <PendingSkeletons.Provider value={context}>
        <div hidden={!open}>{children}</div>
      </PendingSkeletons.Provider>
    </>
  );
}
