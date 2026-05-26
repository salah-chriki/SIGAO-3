/**
 * Hook to track which documents have been consulted (viewed/downloaded) by the current user
 * Uses localStorage to persist consultation state per project/user combination
 */

import { useCallback, useState, useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import type { Document } from '@/lib/types';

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
    console.warn('Failed to parse consultation records:', error);
    return new Set();
  }
}

/**
 * Hook for managing document consultation tracking
 * @param projectId - The project/DAO ID
 * @returns Object with consultation tracking methods and queries
 */
export function useDocumentConsultation(projectId: string) {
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
  useEffect(() => {
    const storageKey = getStorageKey();
    setConsultedDocumentIds(readConsultedIds(storageKey));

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
  }, [getStorageKey]);

  /**
   * Mark a document as consulted (viewed or downloaded)
   * @param documentId - The document ID or name
   * @param action - The type of consultation (viewed or downloaded)
   */
  const markAsConsulted = useCallback(
    (documentId: string, action: 'viewed' | 'downloaded' = 'viewed') => {
      if (!user) return;

      setConsultedDocumentIds(prev => new Set([...prev, documentId]));

      const storageKey = getStorageKey();
      const stored = localStorage.getItem(storageKey);
      let records: ConsultationRecord[] = [];

      if (stored) {
        try {
          records = JSON.parse(stored);
        } catch (error) {
          console.warn('Failed to parse existing consultation records:', error);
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
        window.dispatchEvent(
          new CustomEvent(CONSULTATION_UPDATE_EVENT, { detail: { storageKey } })
        );
      }
    },
    [user, getStorageKey]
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
      return documents.every(doc => 
        isConsulted(doc.id || doc.name || '')
      );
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
      return documents.filter(doc => 
        !isConsulted(doc.id || doc.name || '')
      );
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
    window.dispatchEvent(
      new CustomEvent(CONSULTATION_UPDATE_EVENT, { detail: { storageKey } })
    );
  }, [getStorageKey]);

  return {
    markAsConsulted,
    isConsulted,
    getConsultedIds,
    areAllConsulted,
    getUnConsultedDocuments,
    clearHistory,
  };
}
