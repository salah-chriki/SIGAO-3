'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Document, DocumentCategory } from '@/lib/types';
import { createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToBackend, mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { notifyConsultationsChanged } from '@/hooks/useDocumentConsultation';
import { MAX_FILE_BYTES, formatSize } from './file-kinds';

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

export type LoadState = 'loading' | 'ready' | 'error';

/** The API's own words for a refusal, in French when it has them. */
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
    const message = json?.error?.message ?? json?.message;
    if (json?.error?.code === 'STAGE_LOCKED' || json?.error?.code === 'REASON_REQUIRED') return message;
    if (status === 403) return 'Vous ne pouvez pas modifier ce document.';
    if (message) return message;
  } catch {
    /* not JSON */
  }
  if (status === 403) return 'Vous ne pouvez pas modifier ce document.';
  if (status === 413) return 'Fichier trop volumineux (maximum 10 Mo).';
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
export function useDaoDocuments(projectId: string, currentUserName?: string) {
  const [documents, setDocuments] = useState<DossierDocument[]>([]);
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [load, setLoad] = useState<LoadState>('loading');
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    if (!projectId) return;
    setLoad('loading');
    try {
      const res = await fetch(`/api/documents/dao/${encodeURIComponent(projectId)}`, {
        credentials: 'include',
        headers: { 'content-type': 'application/json', ...createAuthHeaders() },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rows: Record<string, unknown>[] = Array.isArray(json) ? json : (json?.data ?? []);
      if (!mounted.current) return;
      setDocuments(rows.map(normalize));
      setLoad('ready');
    } catch {
      if (mounted.current) setLoad('error');
    }
  }, [projectId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const uploadOne = useCallback(
    async (item: PendingUpload) => {
      const patchPending = (change: Partial<PendingUpload>) =>
        setPending(prev => prev.map(p => (p.key === item.key ? { ...p, ...change } : p)));
      if (item.file.size > MAX_FILE_BYTES) {
        patchPending({ error: `Fichier trop volumineux : ${formatSize(item.file.size)} (maximum 10 Mo).` });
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
        const json = JSON.parse(res.body);
        // the upload response doesn't load the uploader: it's the current user
        const stored = { ...normalize(json?.document ?? json?.data ?? {}), uploaderName: currentUserName, uploaderActive: true };
        if (!mounted.current) return;
        setPending(prev => prev.filter(p => p.key !== item.key));
        setDocuments(prev => [...prev, stored]);
      } catch {
        patchPending({ error: 'Connexion perdue pendant l’envoi.' });
      }
    },
    [projectId, currentUserName]
  );

  const upload = useCallback(
    (files: File[], categoryOf: (file: File) => DocumentCategory) => {
      const items = files.map((file, i) => ({
        key: `${Date.now()}-${i}-${file.name}`,
        file,
        category: categoryOf(file),
        progress: 0,
      }));
      setPending(prev => [...prev, ...items]);
      items.forEach(item => void uploadOne(item));
      return items;
    },
    [uploadOne]
  );

  const retry = useCallback((item: PendingUpload) => void uploadOne(item), [uploadOne]);
  const dismiss = useCallback((key: string) => setPending(prev => prev.filter(p => p.key !== key)), []);

  /** Returns null on success, else the message to show. */
  const replace = useCallback(
    async (doc: DossierDocument, file: File, onProgress?: (p: number) => void): Promise<string | null> => {
      if (file.size > MAX_FILE_BYTES) return `Fichier trop volumineux : ${formatSize(file.size)} (maximum 10 Mo).`;
      const form = new FormData();
      form.append('File', file);
      try {
        const res = await send('PUT', `/api/documents/${encodeURIComponent(doc.id)}/replace-file`, form, p => onProgress?.(p));
        if (res.status >= 300) return errorMessage(res, 'Le remplacement a échoué.');
        await reload();
        notifyConsultationsChanged(projectId); // the new version must be read again
        return null;
      } catch {
        return 'Connexion perdue pendant l’envoi.';
      }
    },
    [projectId, reload]
  );

  const update = useCallback(
    async (doc: DossierDocument, change: { name?: string; category?: DocumentCategory; description?: string }): Promise<string | null> => {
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
        if (!res.ok) return errorMessage(res, 'La modification a échoué.');
        setDocuments(prev =>
          prev.map(d =>
            d.id === doc.id
              ? { ...d, name: change.name ?? d.name, category: change.category ?? d.category, description: change.description ?? d.description }
              : d
          )
        );
        return null;
      } catch {
        return 'Connexion perdue.';
      }
    },
    []
  );

  const remove = useCallback(async (doc: DossierDocument, reason?: string): Promise<string | null> => {
    try {
      const query = reason ? `?reason=${encodeURIComponent(reason)}` : '';
      const res = await fetch(`/api/documents/${encodeURIComponent(doc.id)}${query}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: createAuthHeaders(),
      });
      if (!res.ok) return errorMessage(res, 'La suppression a échoué.');
      setDocuments(prev => prev.filter(d => d.id !== doc.id));
      return null;
    } catch {
      return 'Connexion perdue.';
    }
  }, []);

  return { documents, pending, load, reload, upload, retry, dismiss, replace, update, remove };
}
