'use client';

import { useEffect } from 'react';

/**
 * Asks the browser to confirm before the tab is closed or reloaded while a form holds changes that were not saved
 * to the server. (Moving to another SIGAO page isn't covered: the local draft, lib/form-drafts, brings the fields
 * back there.)
 */
export function useUnsavedChangesWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = ''; // required by Chrome to show its own confirmation
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
