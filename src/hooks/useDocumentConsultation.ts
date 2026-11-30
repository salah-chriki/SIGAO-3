/**
 * Hook to track which documents have been consulted (viewed/downloaded) by the current user
 * Uses localStorage to persist consultation state per project/user combination
 */

import { useCallback, useState, useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import type { Document } from '@/lib/types';
import { isFlagOn } from '@/lib/feature-flags';
import { createAuthHeaders } from '@/lib/auth-utils';
import { invalidateAlerts } from '@/stores/alert-store';
import { logger } from '@/lib/logger';
import { useHasHydrated } from '@/hooks/use-has-hydrated';

interface ConsultationRecord {
  documentId: string;
  userId: string;
  consultedAt: string; // ISO timestamp
  action: 'viewed' | 'downloaded';
}

const STORAGE_KEY_PREFIX = 'document_consultations_';
const CONSULTATION_UPDATE_EVENT = 'document-consultation-updated';

function readConsultedIds(storageKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  const stored = localStorage.getItem(storageKey);
  if (!stored) return new Set();
  try {
    const records: ConsultationRecord[] = JSON.parse(stored);
    return new Set(records.map(r => r.documentId));
  } catch (error) {
    logger.warn('Failed to parse consultation records:', error);
    return new Set();
  }
}

/**
 * Hook for managing document consultation tracking
 * @param projectId - The project/DAO ID
 * @returns Object with consultation tracking methods and queries
 */
export function useDocumentConsultation(projectId: string) {
  // Both are called on every render (rules of hooks); only the active one fetches or stores anything.
  const v2 = isFlagOn('DAO_DOCUMENTS_V2');
  const local = useLocalDocumentConsultation(projectId, !v2);
  const server = useServerDocumentConsultation(projectId, v2);
  return v2 ? server : local;
}

/** Fired after a read is recorded or a file is replaced, so every mounted copy of the hook refetches. */
export const SERVER_CONSULTATION_EVENT = 'document-consultation-server-updated';

export function notifyConsultationsChanged(projectId: string) {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent(SERVER_CONSULTATION_EVENT, { detail: { projectId } }));
}

/**
 * The user's reads of one dossier, one request at a time: the dossier view and its checklist both mount a copy of the
 * hook, and each asked the same list. A request on its way is shared; a later refresh asks again.
 */
const readsOnTheirWay = new Map<string, Promise<{ ok: boolean; rows: { documentId: string }[] }>>();
function readReads(projectId: string) {
  let request = readsOnTheirWay.get(projectId);
  if (!request) {
    request = fetch(`/api/documents/dao/${encodeURIComponent(projectId)}/consultations?mine=current`, {
      credentials: 'include',
      headers: createAuthHeaders(),
      cache: 'no-store',
    })
      .then(async res => ({
        ok: res.ok,
        rows: res.ok ? (((await res.json())?.data ?? []) as { documentId: string }[]) : [],
      }))
      .finally(() => readsOnTheirWay.delete(projectId));
    readsOnTheirWay.set(projectId, request);
  }
  return request;
}

/**
 * Dossier v2 (decision 5): reads are recorded on the server per file version and stage, and the server enforces them
 * when the DAO moves on. The set holds the ids of documents whose CURRENT version the user read at the CURRENT stage.
 */
function useServerDocumentConsultation(projectId: string, active: boolean) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  // false until the first answer (or failure): the gates must not judge the reads before they are known
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!active || !projectId) return;
    await readReads(projectId)
      .then(
        ({ ok, rows }) => {
          if (ok) setIds(new Set(rows.map(r => r.documentId)));
        },
        error => logger.warn('Failed to load reading records:', error)
      )
      .finally(() => setLoaded(true));
  }, [active, projectId]);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<{ projectId: string }>).detail?.projectId === projectId) void refresh();
    };
    window.addEventListener(SERVER_CONSULTATION_EVENT, onChange);
    return () => window.removeEventListener(SERVER_CONSULTATION_EVENT, onChange);
  }, [active, projectId, refresh]);

  const markAsConsulted = useCallback(
    /** Resolves to false when the server did not record the read (the "Lu" mark is then taken back). */
    async (documentId: string, action: 'viewed' | 'downloaded' = 'viewed'): Promise<boolean> => {
      if (!active || !documentId) return false;
      setIds(prev => new Set([...prev, documentId]));
      let recorded = false;
      try {
        const res = await fetch(`/api/documents/${encodeURIComponent(documentId)}/consultations`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json', ...createAuthHeaders() },
          body: JSON.stringify({ method: action === 'downloaded' ? 'download' : 'preview' }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        recorded = true;
        invalidateAlerts(); // one piece fewer to read before validating
      } catch (error) {
        logger.warn('Failed to record the read:', error);
        // take the optimistic "read" back now, not when the refetch lands: a retry must not find it already read
        setIds(prev => {
          const next = new Set(prev);
          next.delete(documentId);
          return next;
        });
      }
      notifyConsultationsChanged(projectId);
      return recorded;
    },
    [active, projectId]
  );

  const isConsulted = useCallback((documentId: string) => ids.has(documentId), [ids]);
  const getConsultedIds = useCallback(() => ids, [ids]);
  const areAllConsulted = useCallback((documents: Document[]) => documents.every(doc => ids.has(doc.id || '')), [ids]);
  const getUnConsultedDocuments = useCallback(
    (documents: Document[]) => documents.filter(doc => !ids.has(doc.id || '')),
    [ids]
  );
  // Reading records are evidence: they are never cleared from the client
  const clearHistory = useCallback(() => undefined, []);

  return {
    markAsConsulted,
    isConsulted,
    getConsultedIds,
    areAllConsulted,
    getUnConsultedDocuments,
    clearHistory,
    refresh,
    loaded: !active || !projectId || loaded,
  };
}

function useLocalDocumentConsultation(projectId: string, active: boolean) {
  const { user } = useAuthStore();
  const [consultedDocumentIds, setConsultedDocumentIds] = useState<Set<string>>(new Set());

  // Get storage key for this project
  const getStorageKey = useCallback(() => {
    return `${STORAGE_KEY_PREFIX}${projectId}_${user?.id || 'anonymous'}`;
  }, [projectId, user?.id]);

  // Load on mount and keep in sync with other hook instances in the same tab
  // (different components mount their own copy of this hook, so a download
  // marking a doc as consulted must broadcast to all instances) AND with
  // other tabs via the native `storage` event.
  // Read the stored ids once the page has hydrated (the server has no storage), and again for another key
  const hydrated = useHasHydrated();
  const loadKey = active && hydrated ? getStorageKey() : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  if (loadKey !== loadedKey) {
    setLoadedKey(loadKey);
    if (loadKey !== null) setConsultedDocumentIds(readConsultedIds(loadKey));
  }

  useEffect(() => {
    if (!active) return;
    const storageKey = getStorageKey();

    const handleSameTabUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ storageKey: string }>).detail;
      if (detail?.storageKey === storageKey) {
        setConsultedDocumentIds(readConsultedIds(storageKey));
      }
    };

    const handleCrossTabUpdate = (event: StorageEvent) => {
      if (event.key === storageKey) {
        setConsultedDocumentIds(readConsultedIds(storageKey));
      }
    };

    window.addEventListener(CONSULTATION_UPDATE_EVENT, handleSameTabUpdate);
    window.addEventListener('storage', handleCrossTabUpdate);

    return () => {
      window.removeEventListener(CONSULTATION_UPDATE_EVENT, handleSameTabUpdate);
      window.removeEventListener('storage', handleCrossTabUpdate);
    };
  }, [getStorageKey, active]);

  /**
   * Mark a document as consulted (viewed or downloaded)
   * @param documentId - The document ID or name
   * @param action - The type of consultation (viewed or downloaded)
   */
  const markAsConsulted = useCallback(
    (documentId: string, action: 'viewed' | 'downloaded' = 'viewed') => {
      if (!user || !active) return;

      setConsultedDocumentIds(prev => new Set([...prev, documentId]));

      const storageKey = getStorageKey();
      const stored = localStorage.getItem(storageKey);
      let records: ConsultationRecord[] = [];

      if (stored) {
        try {
          records = JSON.parse(stored);
        } catch (error) {
          logger.warn('Failed to parse existing consultation records:', error);
        }
      }

      // Add new record (avoid duplicates by checking if already exists)
      const isNewRecord = !records.some(r => r.documentId === documentId);
      if (isNewRecord) {
        records.push({
          documentId,
          userId: user.id,
          consultedAt: new Date().toISOString(),
          action,
        });
      }

      localStorage.setItem(storageKey, JSON.stringify(records));

      // Notify other hook instances mounted in the same tab so they refresh
      // their in-memory Set from localStorage. Cross-tab updates are handled
      // by the native `storage` event listener in the mount effect.
      if (isNewRecord) {
        window.dispatchEvent(new CustomEvent(CONSULTATION_UPDATE_EVENT, { detail: { storageKey } }));
      }
    },
    [user, getStorageKey, active]
  );

  /**
   * Check if a document has been consulted
   * @param documentId - The document ID or name
   * @returns true if the document has been consulted by current user
   */
  const isConsulted = useCallback(
    (documentId: string): boolean => {
      return consultedDocumentIds.has(documentId);
    },
    [consultedDocumentIds]
  );

  /**
   * Get all consulted document IDs
   * @returns Set of consulted document IDs
   */
  const getConsultedIds = useCallback(() => {
    return consultedDocumentIds;
  }, [consultedDocumentIds]);

  /**
   * Check if all required documents have been consulted
   * @param documents - Array of required documents
   * @returns true if all documents are consulted
   */
  const areAllConsulted = useCallback(
    (documents: Document[]): boolean => {
      return documents.every(doc => isConsulted(doc.id || doc.name || ''));
    },
    [isConsulted]
  );

  /**
   * Get documents that haven't been consulted yet
   * @param documents - Array of documents to check
   * @returns Array of documents not yet consulted
   */
  const getUnConsultedDocuments = useCallback(
    (documents: Document[]): Document[] => {
      return documents.filter(doc => !isConsulted(doc.id || doc.name || ''));
    },
    [isConsulted]
  );

  /**
   * Clear consultation history for this project (for testing or reset)
   */
  const clearHistory = useCallback(() => {
    const storageKey = getStorageKey();
    localStorage.removeItem(storageKey);
    setConsultedDocumentIds(new Set());
    window.dispatchEvent(new CustomEvent(CONSULTATION_UPDATE_EVENT, { detail: { storageKey } }));
  }, [getStorageKey]);

  const refresh = useCallback(async () => undefined, []);

  return {
    markAsConsulted,
    isConsulted,
    getConsultedIds,
    areAllConsulted,
    getUnConsultedDocuments,
    clearHistory,
    refresh,
    // read from localStorage on mount, nothing to wait for
    loaded: true,
  };
}
