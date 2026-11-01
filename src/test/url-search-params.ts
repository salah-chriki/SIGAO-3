import { useSyncExternalStore } from 'react';

// A stand-in for next/navigation's useSearchParams in component tests: it follows history.pushState and
// replaceState (as Next does), so a page that keeps its page number in the URL re-renders when it changes it.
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

/** Puts the test back on a page, with an optional query string, before it renders */
export function setUrl(path: string) {
  replaceState(null, '', path);
}
