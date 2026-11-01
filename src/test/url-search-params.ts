import { useSyncExternalStore } from 'react';

// Stand-ins for next/navigation's useSearchParams, usePathname and router in component tests: the router writes
// the URL (history.pushState / replaceState) and useSearchParams follows it, as Next does, so a page that keeps
// its page number in the URL re-renders when it changes it.
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

const pushState = window.history.pushState.bind(window.history);
const replaceState = window.history.replaceState.bind(window.history);
window.history.pushState = (...args) => {
  pushState(...args);
  notify();
};
window.history.replaceState = (...args) => {
  replaceState(...args);
  notify();
};

export function useSearchParams() {
  const search = useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => window.location.search
  );
  return new URLSearchParams(search);
}

export const usePathname = () => window.location.pathname;

/** One object, like Next's: pages that reload when `router` changes would loop on a new one per render */
export const router = {
  push: (url: string) => window.history.pushState(null, '', url),
  replace: (url: string) => window.history.replaceState(null, '', url),
  back: () => window.history.back(),
  forward: () => window.history.forward(),
  refresh: () => {},
  prefetch: () => {},
};
export const useRouter = () => router;

/** Puts the test back on a page, with an optional query string, before it renders */
export function setUrl(path: string) {
  replaceState(null, '', path);
  notify();
}
