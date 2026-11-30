'use client';

import { useCallback, useEffect, useState } from 'react';
import { createAuthHeaders } from '@/lib/auth-utils';
import { invalidateAlerts } from '@/stores/alert-store';
import type { DossierReviews, ReviewDecision } from '@/lib/document-review';

/** Any review written in this tab: every view of the dossier reloads its copy (documents section, decision buttons). */
export const REVIEWS_EVENT = 'dao-reviews-updated';

export function notifyReviewsChanged(projectId: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(REVIEWS_EVENT, { detail: { projectId } }));
}

export interface FindingDraft {
  category: string;
  reference?: string;
  text: string;
}

export interface DocumentVersionRow {
  number: number;
  fileName: string;
  size: number;
  contentType?: string | null;
  sha256?: string | null;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
  recordedAt: string;
  backfilled: boolean;
  current: boolean;
}

export interface DocumentVersions {
  documentId: string;
  currentVersion: number;
  earliestKept: number | null;
  versions: DocumentVersionRow[];
}

/** The API's own words for a refusal (it writes them in French for the user), else ours. */
async function refusal(res: Response, fallback: string): Promise<string> {
  try {
    const json = await res.json();
    const message = json?.error?.message;
    if (typeof message === 'string' && message) return message;
  } catch {
    /* no JSON body */
  }
  if (res.status === 403) return 'Vous n’avez pas les droits nécessaires pour cette action.';
  return fallback;
}

async function send(url: string, body: unknown): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...createAuthHeaders() },
    body: JSON.stringify(body),
  });
}

/** A dossier's reviews; throws on a failed or malformed answer. */
async function fetchReviews(projectId: string): Promise<DossierReviews> {
  const res = await fetch(`/api/documents/dao/${encodeURIComponent(projectId)}/reviews`, {
    credentials: 'include',
    headers: createAuthHeaders(),
  });
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json())?.data;
  // only a well-formed answer counts: anything else leaves the reviews unknown (no badge, no gate)
  if (!data || !Array.isArray(data.documents) || !Array.isArray(data.reviews) || !Array.isArray(data.missing))
    throw new Error('malformed');
  return data as DossierReviews;
}

/**
 * A dossier's per-version reviews: each piece's state at the current stage, every decision and every point. The
 * actions resolve to null when the server recorded them, else to the message to show.
 */
export function useDaoReviews(projectId: string, enabled = true) {
  const [reviews, setReviews] = useState<DossierReviews | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!projectId || !enabled) return;
    await fetchReviews(projectId).then(
      data => {
        setReviews(data);
        setFailed(false);
      },
      () => setFailed(true)
    );
  }, [projectId, enabled]);

  useEffect(() => {
    void reload();
    const onChange = (e: Event) => {
      if ((e as CustomEvent<{ projectId: string }>).detail?.projectId === projectId) void reload();
    };
    window.addEventListener(REVIEWS_EVENT, onChange);
    return () => window.removeEventListener(REVIEWS_EVENT, onChange);
  }, [projectId, reload]);

  const after = useCallback(
    async (res: Response, fallback: string): Promise<string | null> => {
      if (!res.ok) return refusal(res, fallback);
      notifyReviewsChanged(projectId);
      invalidateAlerts();
      return null;
    },
    [projectId]
  );

  const decide = useCallback(
    async (documentId: string, version: number, decision: ReviewDecision, findings: FindingDraft[], note?: string) => {
      try {
        const res = await send(`/api/documents/${encodeURIComponent(documentId)}/reviews`, {
          version,
          decision,
          findings,
          note: note || undefined,
        });
        return after(res, 'La décision n’a pas été enregistrée.');
      } catch {
        return 'Connexion perdue : la décision n’a pas été enregistrée.';
      }
    },
    [after]
  );

  const reportMissing = useCallback(
    async (category: string, text: string, reference?: string) => {
      try {
        const res = await send(`/api/documents/dao/${encodeURIComponent(projectId)}/missing-pieces`, {
          category,
          text,
          reference: reference || undefined,
        });
        return after(res, 'La pièce manquante n’a pas été enregistrée.');
      } catch {
        return 'Connexion perdue : la pièce manquante n’a pas été enregistrée.';
      }
    },
    [after, projectId]
  );

  const answer = useCallback(
    async (findingId: string, text: string) => {
      try {
        const res = await send(`/api/documents/findings/${encodeURIComponent(findingId)}/answer`, { text });
        return after(res, 'La réponse n’a pas été enregistrée.');
      } catch {
        return 'Connexion perdue : la réponse n’a pas été enregistrée.';
      }
    },
    [after]
  );

  // first load still running: no gate may be judged on « no reviews » yet (the buttons would flash enabled)
  const loading = enabled && !!projectId && reviews === null && !failed;

  return { reviews, failed, loading, reload, decide, reportMissing, answer };
}

/** Every file a document has had, oldest first. Throws when they can't be loaded. */
export async function fetchVersions(documentId: string): Promise<DocumentVersions> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/versions`, {
    credentials: 'include',
    headers: createAuthHeaders(),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).data as DocumentVersions;
}

/** One version's file, as a blob to save. */
export async function fetchVersionFile(documentId: string, number: number): Promise<Blob> {
  const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/versions/${number}/download`, {
    credentials: 'include',
    headers: createAuthHeaders(),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.blob();
}
