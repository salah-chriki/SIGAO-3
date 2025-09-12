/**
 * Test suite for useBulkDocumentSelection hook
 */

import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useBulkDocumentSelection } from '@/hooks/use-bulk-document-selection';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import { useAuthStore } from '@/stores/auth-store';
import type { Document, User } from '@/lib/types';

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn()
}));

describe('useBulkDocumentSelection', () => {
  const mockCurrentUser: User = {
    id: 'user-1',
    name: 'Current User',
    email: 'current@example.com',
    role: 'ST'
  };

  const mockDocuments: Document[] = [
    {
      id: 'doc-1',
      name: 'My Document 1.pdf',
      url: '#',
      uploadedBy: 'user-1',
      uploadedByUser: {
        id: 'user-1',
        name: 'Current User',
        email: 'current@example.com'
      }
    },
    {
      id: 'doc-2',
      name: 'Other Document.pdf',
      url: '#',
      uploadedBy: 'user-2',
      uploadedByUser: {
        id: 'user-2',
        name: 'Other User',
        email: 'other@example.com'
      }
    }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (useAuthStore as any).mockReturnValue({ user: mockCurrentUser });
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <DocumentOwnershipProvider>{children}</DocumentOwnershipProvider>
  );

  it('should calculate correct statistics', () => {
    const { result } = renderHook(
      () => useBulkDocumentSelection(mockDocuments),
      { wrapper }
    );

    expect(result.current.stats.totalDocuments).toBe(2);
    expect(result.current.stats.selectableCount).toBe(1); // Only owned document
    expect(result.current.stats.restrictedCount).toBe(1); // Other user's document
    expect(result.current.stats.selectedCount).toBe(0);
  });

  it('should allow selecting documents', () => {
    const { result } = renderHook(
      () => useBulkDocumentSelection(mockDocuments),
      { wrapper }
    );

    act(() => {
      result.current.actions.selectDocument('doc-1');
    });

    expect(result.current.stats.selectedCount).toBe(1);
    expect(result.current.actions.isDocumentSelected('doc-1')).toBe(true);
  });

  it('should validate bulk operations correctly', () => {
    const { result } = renderHook(
      () => useBulkDocumentSelection(mockDocuments),
      { wrapper }
    );

    // Initially should not be able to proceed
    let validation = result.current.validateBulkOperation('delete');
    expect(validation.canProceed).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);

    // Select a document
    act(() => {
      result.current.actions.selectDocument('doc-1');
    });

    // Should now be able to proceed
    validation = result.current.validateBulkOperation('delete');
    expect(validation.canProceed).toBe(true);
    expect(validation.errors.length).toBe(0);
  });
});