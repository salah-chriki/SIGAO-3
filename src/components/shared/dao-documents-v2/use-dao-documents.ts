'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Document, DocumentCategory } from '@/lib/types';
import { createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToBackend, mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { notifyConsultationsChanged } from '@/hooks/useDocumentConsultation';
import { invalidateAlerts } from '@/stores/alert-store';
import { fileProblem } from './file-kinds';

/** A stored document as the v2 API returns it. */
export interface DossierDocument extends Document {
  id: string;
  category: DocumentCategory;
  createdAt?: string;
  updatedAt?: string;
  fileVersion?: number;
  uploaderName?: string | null;
  uploaderActive?: boolean | null;
}

/** A file being sent, or that failed: shown in its slot until it's stored or removed. */
export interface PendingUpload {
  key: string;
  file: File;
  category: DocumentCategory;
  progress: number;
  error?: string;
}

/** One line of a document's history (GET /documents/{id}/history). */
export interface DocumentEvent {
  kind: 'upload' | 'replace' | 'update' | 'read';
  at: string;
  userName?: string | null;
  userRole?: string | null;
  fileVersion?: number | null;
  details?: Record<string, unknown> | null;
}

export type LoadState = 'loading' | 'ready' | 'error';

/** Files sent at once; the rest wait their turn (a 20-file drop must not open 20 connections). */
const MAX_PARALLEL_UPLOADS = 3;
/** Coming back to the tab refreshes the list when it is older than this. */
const STALE_AFTER_MS = 30_000;

/** Refusals whose message the API writes in French, for the user: shown as they are. */
const SHOWN_AS_IS = new Set([
  'STAGE_LOCKED',
  'CATEGORY_HAS_DOCUMENT',
  'REASON_REQUIRED',
  'INVALID_FILE_TYPE',
  'FILE_TOO_LARGE',
  'EMPTY_FILE',
  'MISSING_FILENAME',
  'INVALID_FILENAME_CHARACTERS',
]);

/** What to tell the user about a refusal: the API's own words when they are meant for them, else ours, in French. */
async function errorMessage(res: Response | { status: number; body: string }, fallback: string): Promise<string> {
  const status = res.status;
  let text = '';
  try {
    text = 'body' in res && typeof res.body === 'string' ? res.body : await (res as Response).text();
  } catch {
    /* no body */
  }
  try {
    const json = JSON.parse(text);
    const code = json?.error?.code;
    const message = json?.error?.message ?? json?.message;
    if (SHOWN_AS_IS.has(code) && message) return message;
    if (code === 'DOCUMENT_IN_USE') return 'Ce document est utilisé ailleurs et ne peut pas être supprimé.';
  } catch {
    /* not JSON */
  }
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous, puis réessayez.';
  if (status === 403) return 'Vous ne pouvez pas modifier ce document.';
  if (status === 404) return 'Ce document n’existe plus : il a été supprimé entre-temps.';
  if (status === 413) return 'Fichier trop volumineux (maximum 10 Mo).';
  // other messages are the API's technical English: not shown
  return fallback;
}

function normalize(raw: Record<string, unknown>): DossierDocument {
  return { ...(raw as unknown as DossierDocument), category: mapCategoryToFrontend(raw.category as string) };
}

function send(
  method: 'POST' | 'PUT',
  url: string,
  form: FormData,
  onProgress: (percent: number) => void
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(createAuthHeaders())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = e => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => reject(new Error('network'));
    xhr.send(form);
  });
}

/**
 * Fetch, upload, replace, update and delete the documents of one DAO, with one error path. Every change is saved
 * immediately (there is no "save" step).
 */
/** The DAO's documents; throws when they can't be loaded. */
async function fetchDocuments(projectId: string): Promise<DossierDocument[]> {
  const res = await fetch(`/api/documents/dao/${encodeURIComponent(projectId)}`, {
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...createAuthHeaders() },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const rows: Record<string, unknown>[] = Array.isArray(json) ? json : (json?.data ?? []);
  return rows.map(normalize);
}

export function useDaoDocuments(projectId: string, currentUserName?: string) {
  const [documents, setDocuments] = useState<DossierDocument[]>([]);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [load, setLoad] = useState<LoadState>('loading');
  const mounted = useRef(true);
  const loadedAt = useRef(0);
  const queue = useRef<PendingUpload[]>([]);
  const sending = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A new DAO's list is loading until it arrives (the list shown meanwhile stays until then)
  const [listFor, setListFor] = useState(projectId);
  if (listFor !== projectId) {
    setListFor(projectId);
    if (projectId) setLoad('loading');
  }

  /** Fetches the list and shows it; a failure shows the error state unless `silent`. */
  const request = useCallback(
    (silent: boolean) =>
      fetchDocuments(projectId).then(
        documents => {
          if (!mounted.current) return;
          loadedAt.current = Date.now();
          setDocuments(documents);
          setLoad('ready');
        },
        () => {
          if (mounted.current && !silent) setLoad('error');
        }
      ),
    [projectId]
  );

  /**
   * Loads the list. `silent` refreshes what is already shown: no skeleton, and a failure leaves the list as it is
   * (the rows on screen are still true enough, and their actions answer for themselves).
   */
  const reload = useCallback(
    async ({ silent = false }: { silent?: boolean } = {}) => {
      if (!projectId) return;
      if (!silent) setLoad('loading');
      await request(silent);
    },
    [projectId, request]
  );

  useEffect(() => {
    if (projectId) void request(false);
  }, [projectId, request]);

  // Someone else may have added, replaced or removed a file while this tab was in the background
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || loadedAt.current === 0) return;
      if (Date.now() - loadedAt.current < STALE_AFTER_MS || sending.current > 0) return;
      void reload({ silent: true });
      notifyConsultationsChanged(projectId);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [projectId, reload]);

  const uploadOne = useCallback(
    async (item: PendingUpload) => {
      const patchPending = (change: Partial<PendingUpload>) =>
        setPending(prev => prev.map(p => (p.key === item.key ? { ...p, ...change } : p)));
      const problem = fileProblem(item.file);
      if (problem) {
        patchPending({ error: problem });
        return;
      }
      patchPending({ error: undefined, progress: 0 });
      const form = new FormData();
      form.append('File', item.file);
      form.append('Name', item.file.name);
      form.append('Category', mapCategoryToBackend(item.category));
      form.append('DaoId', projectId);
      try {
        const res = await send('POST', '/api/documents/upload', form, progress => patchPending({ progress }));
        if (res.status >= 300) {
          patchPending({ error: await errorMessage(res, 'L’envoi a échoué.') });
          return;
        }
        invalidateAlerts(); // a missing piece may have arrived
        const json = JSON.parse(res.body);
        // the upload response doesn't load the uploader: it's the current user
        const stored = {
          ...normalize(json?.document ?? json?.data ?? {}),
          uploaderName: currentUserName,
          uploaderActive: true,
        };
        if (!mounted.current) return;
        setPending(prev => prev.filter(p => p.key !== item.key));
        setDocuments(prev => [...prev, stored]);
      } catch {
        patchPending({ error: 'Connexion perdue pendant l’envoi.' });
      }
    },
    [projectId, currentUserName]
  );

  /** Sends the queued files, MAX_PARALLEL_UPLOADS at a time, in the order they were added. */
  const drain = useCallback(() => {
    const next = () => {
      while (sending.current < MAX_PARALLEL_UPLOADS && queue.current.length > 0) {
        const item = queue.current.shift()!;
        sending.current += 1;
        void uploadOne(item).finally(() => {
          sending.current -= 1;
          next();
        });
      }
    };
    next();
  }, [uploadOne]);

  const upload = useCallback(
    (files: File[], categoryOf: (file: File) => DocumentCategory) => {
      const items = files.map((file, i) => ({
        key: `${Date.now()}-${i}-${file.name}`,
        file,
        category: categoryOf(file),
        progress: 0,
      }));
      setPending(prev => [...prev, ...items]);
      queue.current.push(...items);
      drain();
      return items;
    },
    [drain]
  );

  const retry = useCallback(
    (item: PendingUpload) => {
      queue.current.push(item);
      drain();
    },
    [drain]
  );
  const dismiss = useCallback((key: string) => {
    queue.current = queue.current.filter(p => p.key !== key);
    setPending(prev => prev.filter(p => p.key !== key));
  }, []);

  /** A change was refused because the document is gone: show the list as it now is. */
  const refreshIfGone = useCallback(
    (status: number) => {
      if (status === 404) void reload({ silent: true });
    },
    [reload]
  );

  /** Returns null on success, else the message to show. */
  const replace = useCallback(
    async (doc: DossierDocument, file: File, onProgress?: (p: number) => void): Promise<string | null> => {
      const problem = fileProblem(file);
      if (problem) return problem;
      const form = new FormData();
      form.append('File', file);
      try {
        const res = await send('PUT', `/api/documents/${encodeURIComponent(doc.id)}/replace-file`, form, p =>
          onProgress?.(p)
        );
        if (res.status >= 300) {
          refreshIfGone(res.status);
          return errorMessage(res, 'Le remplacement a échoué.');
        }
        // the answer is the document as stored (new name, size, version): the row changes in place, nothing reloads
        let stored: Partial<DossierDocument> | null = null;
        try {
          const raw = JSON.parse(res.body)?.document;
          if (raw?.id) stored = normalize(raw);
        } catch {
          /* no usable body: refetch below */
        }
        if (stored && mounted.current)
          setDocuments(prev =>
            prev.map(d =>
              // the answer doesn't load the uploader, who hasn't changed
              d.id === doc.id ? { ...d, ...stored, uploaderName: d.uploaderName, uploaderActive: d.uploaderActive } : d
            )
          );
        else await reload({ silent: true });
        notifyConsultationsChanged(projectId); // the new version must be read again
        invalidateAlerts();
        return null;
      } catch {
        return 'Connexion perdue pendant l’envoi.';
      }
    },
    [projectId, reload, refreshIfGone]
  );

  const update = useCallback(
    async (
      doc: DossierDocument,
      change: { name?: string; category?: DocumentCategory; description?: string }
    ): Promise<string | null> => {
      try {
        const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'content-type': 'application/json', ...createAuthHeaders() },
          body: JSON.stringify({
            name: change.name,
            category: change.category ? mapCategoryToBackend(change.category) : undefined,
            description: change.description,
          }),
        });
        if (!res.ok) {
          refreshIfGone(res.status);
          return errorMessage(res, 'La modification a échoué.');
        }
        if (change.category) invalidateAlerts(); // a piece may now count as the CPS, the RC…
        setDocuments(prev =>
          prev.map(d =>
            d.id === doc.id
              ? {
                  ...d,
                  name: change.name ?? d.name,
                  category: change.category ?? d.category,
                  description: change.description ?? d.description,
                }
              : d
          )
        );
        return null;
      } catch {
        return 'Connexion perdue.';
      }
    },
    [refreshIfGone]
  );

  const remove = useCallback(async (doc: DossierDocument, reason?: string): Promise<string | null> => {
    try {
      const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
      const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}${query}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: createAuthHeaders(),
      });
      // already deleted by someone else: the result the user wanted
      if (!res.ok && res.status !== 404) return errorMessage(res, 'La suppression a échoué.');
      setDocuments(prev => prev.filter(d => d.id !== doc.id));
      invalidateAlerts();
      return null;
    } catch {
      return 'Connexion perdue.';
    }
  }, []);

  /** The document's events, oldest first. Throws when they can't be loaded. */
  const history = useCallback(async (doc: DossierDocument): Promise<DocumentEvent[]> => {
    const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/history`, {
      credentials: 'include',
      headers: createAuthHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : [];
  }, []);

  return { documents, pending, load, reload, upload, retry, dismiss, replace, update, remove, history };
}
