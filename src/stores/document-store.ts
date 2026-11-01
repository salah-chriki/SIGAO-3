import { create } from 'zustand';
import type { Document } from '@/lib/types';
import { createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';

interface DocumentStoreState {
  // map daoId -> documents
  byDaoId: Record<string, Document[]>;
  getDocuments: (daoId: string) => Document[];
  setDocuments: (daoId: string, documents: Document[]) => void;
  fetchDocuments: (daoId: string) => Promise<Document[]>;
  clearDocuments: (daoId: string) => void;
}

const EMPTY_DOCUMENTS: Document[] = [];

export const useDocumentStore = create<DocumentStoreState>((set, get) => ({
  byDaoId: {},
  getDocuments: (daoId: string) => {
    return get().byDaoId[daoId] ?? EMPTY_DOCUMENTS;
  },
  setDocuments: (daoId: string, documents: Document[]) => {
    set(state => ({ byDaoId: { ...state.byDaoId, [daoId]: documents } }));
  },
  fetchDocuments: async (daoId: string) => {
    if (!daoId) return [];

    const cached = get().byDaoId[daoId];
    if (cached) return cached;

    const response = await fetch(`/api/documents/dao/${daoId}`, {
      credentials: 'include',
      headers: {
        'content-type': 'application/json',
        ...createAuthHeaders(),
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to load documents (${response.status})`);
    }

    const json = await response.json();
    const data: Document[] = Array.isArray(json) ? json : (json?.data ?? []);
    const normalized = data.map(doc => ({
      ...doc,
      category: doc.category ? mapCategoryToFrontend(doc.category) : undefined,
    }));

    set(state => ({ byDaoId: { ...state.byDaoId, [daoId]: normalized } }));
    return normalized;
  },
  clearDocuments: (daoId: string) => {
    set(state => {
      const copy = { ...state.byDaoId };
      delete copy[daoId];
      return { byDaoId: copy };
    });
  },
}));
