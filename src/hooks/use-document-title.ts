'use client';

import { useEffect } from 'react';

const APP_NAME = 'SIGAO';

/**
 * Names the browser tab after the page: « Créer un DAO · SIGAO ». The pages are client components, so they can't
 * export Next metadata; `null` leaves the current name alone. The name goes back to « SIGAO » when the page leaves.
 */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    // Long dossier names are cut: the start is what tells tabs apart
    const short = title.length > 70 ? `${title.slice(0, 69).trimEnd()}…` : title;
    document.title = `${short} · ${APP_NAME}`;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
