/**
 * Tests for optimistic document operations with rollback functionality
 */

import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  useOptimisticDocumentOperations,
  OptimisticDocumentOperationsProvider,
  useOptimisticDocumentOperationsContext
} from '@/hooks/use-optimistic-document-operations';
import { useDocumentOperations } from '@/lib/api-middleware/document-operations';
import { useToast } from '@/hooks/use-toast';
import type { Document } from '@/models/project';

// Mock dependencies
vi.mock('@/lib/api-middleware/document-operations');
vi.mock('@/hooks/use-toast');
vi.mock('@/lib/api-middleware/permission-interceptor', () => ({
  isOwnershipError: vi.fn((error) => error?.response?.status === 403)
}));

const mockUseDocumentOperations = vi.mocked(useDocumentOperations);
const mockUseToast = vi.mocked(useToast);

const mockToast = vi.fn();
const mockDocumentOperations = {
  deleteDocument: vi.fn(),
  updateDocument: vi.fn(),
  replaceDocument: vi.fn(),
  uploadDocument: vi.fn(),
  bulkDeleteDocuments: vi.fn()
};

const mockDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'Test Document 1.pdf',
    size: 1024000,
    category: 'proposal',
    uploadedAt: '2024-01-15T10:00:00Z',
    uploadedBy: 'user-123',
    uploadedByUser: {
      id: 'user-123',
      name: 'John Doe',
      email: 'john@example.com'
    },
    projectId: 'project-1',
    url: '/documents/doc-1.pdf',
    mimeType: 'application/pdf'
  },
  {
    id: 'doc-2',
    name: 'Test Document 2.xlsx',
    size: 512000,
    category: 'financial',
    uploadedAt: '2024-01-16T14:30:00Z',
    uploadedBy: 'user-456',
    uploadedByUser: {
      id: 'user-456',
      name: 'Jane Smith',
      email: 'jane@example.com'
    },
    projectId: 'project-1',
    url: '/documents/doc-2.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }
];

describe('useOptimisticDocumentOperations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseDocumentOperations.mockReturnValue(mockDocumentOperations);
    mockUseToast.mockReturnValue({ toast: mockToast });
    
    // Reset mock implementations
    mockDocumentOperations.deleteDocument.mockResolvedValue(true);
    mockDocumentOperations.updateDocument.mockResolvedValue(mockDocuments[0]);
    mockDocumentOperations.replaceDocument.mockResolvedValue(mockDocuments[0]);
    mockDocumentOperations.uploadDocument.mockResolvedValue(mockDocuments[0]);
    mockDocumentOperations.bulkDeleteDocuments.mockResolvedValue({
      successful: ['doc-1'],
      failed: []
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('optimisticDeleteDocument', () => {
    it('should optimistically remove document and confirm on success', async () => {
      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      function TestComponent() {
        const operations = useOptimisticDocumentOperations();
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticDeleteDocument(
                'project-1',
                mockDocuments[0],
                documents,
                setDocuments
              )}
              data-testid="delete-btn"
            >
              Delete
            </button>
            <div data-testid="document-count">{documents.length}</div>
            <div data-testid="optimistic-state">
              {operations.isDocumentOptimistic('doc-1') ? 'optimistic' : 'normal'}
            </div>
          </div>
        );
      }

      render(<TestComponent />);

      // Initial state
      expect(screen.getByTestId('document-count')).toHaveTextContent('2');
      expect(screen.getByTestId('optimistic-state')).toHaveTextContent('normal');

      // Click delete
      fireEvent.click(screen.getByTestId('delete-btn'));

      // Should immediately remove from UI (optimistic)
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(
          expect.arrayContaining([mockDocuments[1]])
        );
      });

      // Should be in optimistic state
      await waitFor(() => {
        expect(screen.getByTestId('optimistic-state')).toHaveTextContent('optimistic');
      });

      // Wait for operation to complete
      await waitFor(() => {
        expect(mockDocumentOperations.deleteDocument).toHaveBeenCalledWith(
          'project-1',
          'doc-1',
          'Test Document 1.pdf'
        );
      });

      // Should confirm optimistic state
      await waitFor(() => {
        expect(screen.getByTestId('optimistic-state')).toHaveTextContent('normal');
      });
    });

    it('should rollback on permission error', async () => {
      // Mock permission error
      const permissionError = new Error('Permission denied');
      (permissionError as any).response = { status: 403 };
      mockDocumentOperations.deleteDocument.mockRejectedValue(permissionError);

      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      const onRollback = vi.fn();

      function TestComponent() {
        const operations = useOptimisticDocumentOperations({ onRollback });
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticDeleteDocument(
                'project-1',
                mockDocuments[0],
                documents,
                setDocuments
              )}
              data-testid="delete-btn"
            >
              Delete
            </button>
            <div data-testid="document-count">{documents.length}</div>
          </div>
        );
      }

      render(<TestComponent />);

      // Click delete
      fireEvent.click(screen.getByTestId('delete-btn'));

      // Should initially remove from UI
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith([mockDocuments[1]]);
      });

      // Wait for rollback
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(mockDocuments);
      });

      // Should call rollback callback
      await waitFor(() => {
        expect(onRollback).toHaveBeenCalledWith('delete', 'doc-1', permissionError);
      });

      // Should show rollback toast
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Action annulée",
            variant: "destructive"
          })
        );
      });
    });

    it('should handle timeout confirmation', async () => {
      vi.useFakeTimers();

      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      const onConfirm = vi.fn();

      function TestComponent() {
        const operations = useOptimisticDocumentOperations({ 
          optimisticTimeout: 1000,
          onConfirm 
        });
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticDeleteDocument(
                'project-1',
                mockDocuments[0],
                documents,
                setDocuments
              )}
              data-testid="delete-btn"
            >
              Delete
            </button>
            <div data-testid="optimistic-state">
              {operations.isDocumentOptimistic('doc-1') ? 'optimistic' : 'normal'}
            </div>
          </div>
        );
      }

      render(<TestComponent />);

      // Click delete
      fireEvent.click(screen.getByTestId('delete-btn'));

      // Should be optimistic
      await waitFor(() => {
        expect(screen.getByTestId('optimistic-state')).toHaveTextContent('optimistic');
      });

      // Fast-forward past timeout
      act(() => {
        vi.advanceTimersByTime(1100);
      });

      // Should confirm via timeout
      await waitFor(() => {
        expect(onConfirm).toHaveBeenCalledWith('timeout', 'doc-1');
      });

      await waitFor(() => {
        expect(screen.getByTestId('optimistic-state')).toHaveTextContent('normal');
      });
    });
  });

  describe('optimisticUpdateDocument', () => {
    it('should optimistically update document and confirm on success', async () => {
      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      const updatedDocument = {
        ...mockDocuments[0],
        name: 'Updated Document.pdf'
      };
      mockDocumentOperations.updateDocument.mockResolvedValue(updatedDocument);

      function TestComponent() {
        const operations = useOptimisticDocumentOperations();
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticUpdateDocument(
                'project-1',
                'doc-1',
                { name: 'Updated Document.pdf' },
                documents,
                setDocuments
              )}
              data-testid="update-btn"
            >
              Update
            </button>
            <div data-testid="document-name">
              {documents.find(d => d.id === 'doc-1')?.name}
            </div>
          </div>
        );
      }

      render(<TestComponent />);

      // Initial state
      expect(screen.getByTestId('document-name')).toHaveTextContent('Test Document 1.pdf');

      // Click update
      fireEvent.click(screen.getByTestId('update-btn'));

      // Should immediately update in UI (optimistic)
      await waitFor(() => {
        expect(screen.getByTestId('document-name')).toHaveTextContent('Updated Document.pdf');
      });

      // Wait for operation to complete
      await waitFor(() => {
        expect(mockDocumentOperations.updateDocument).toHaveBeenCalledWith(
          'project-1',
          'doc-1',
          { name: 'Updated Document.pdf' },
          'Test Document 1.pdf'
        );
      });

      // Should update with server response
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({ name: 'Updated Document.pdf' })
          ])
        );
      });
    });

    it('should rollback update on error', async () => {
      const updateError = new Error('Update failed');
      mockDocumentOperations.updateDocument.mockRejectedValue(updateError);

      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      function TestComponent() {
        const operations = useOptimisticDocumentOperations();
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticUpdateDocument(
                'project-1',
                'doc-1',
                { name: 'Updated Document.pdf' },
                documents,
                setDocuments
              )}
              data-testid="update-btn"
            >
              Update
            </button>
            <div data-testid="document-name">
              {documents.find(d => d.id === 'doc-1')?.name}
            </div>
          </div>
        );
      }

      render(<TestComponent />);

      // Click update
      fireEvent.click(screen.getByTestId('update-btn'));

      // Should initially update
      await waitFor(() => {
        expect(screen.getByTestId('document-name')).toHaveTextContent('Updated Document.pdf');
      });

      // Should rollback to original
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(mockDocuments);
      });
    });
  });

  describe('optimisticUploadDocument', () => {
    it('should optimistically add document and confirm on success', async () => {
      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      const file = new File(['content'], 'new-document.pdf', { type: 'application/pdf' });
      const uploadedDocument = {
        ...mockDocuments[0],
        id: 'doc-3',
        name: 'new-document.pdf'
      };
      mockDocumentOperations.uploadDocument.mockResolvedValue(uploadedDocument);

      function TestComponent() {
        const operations = useOptimisticDocumentOperations();
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticUploadDocument(
                'project-1',
                file,
                documents,
                setDocuments,
                'other',
                'Test upload'
              )}
              data-testid="upload-btn"
            >
              Upload
            </button>
            <div data-testid="document-count">{documents.length}</div>
          </div>
        );
      }

      render(<TestComponent />);

      // Initial state
      expect(screen.getByTestId('document-count')).toHaveTextContent('2');

      // Click upload
      fireEvent.click(screen.getByTestId('upload-btn'));

      // Should immediately add to UI (optimistic)
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({ name: 'new-document.pdf', isUploading: true })
          ])
        );
      });

      // Wait for operation to complete
      await waitFor(() => {
        expect(mockDocumentOperations.uploadDocument).toHaveBeenCalledWith(
          'project-1',
          file,
          'other',
          'Test upload'
        );
      });

      // Should replace with server response
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({ id: 'doc-3', isUploading: false })
          ])
        );
      });
    });
  });

  describe('optimisticBulkDeleteDocuments', () => {
    it('should handle bulk operations with partial success', async () => {
      let documents = [...mockDocuments];
      const setDocuments = vi.fn((newDocs) => {
        documents = typeof newDocs === 'function' ? newDocs(documents) : newDocs;
      });

      // Mock partial success
      mockDocumentOperations.bulkDeleteDocuments.mockResolvedValue({
        successful: ['doc-1'],
        failed: [{ documentId: 'doc-2', documentName: 'Test Document 2.xlsx', error: new Error('Failed') }]
      });

      function TestComponent() {
        const operations = useOptimisticDocumentOperations();
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticBulkDeleteDocuments(
                'project-1',
                mockDocuments,
                documents,
                setDocuments
              )}
              data-testid="bulk-delete-btn"
            >
              Bulk Delete
            </button>
            <div data-testid="document-count">{documents.length}</div>
          </div>
        );
      }

      render(<TestComponent />);

      // Click bulk delete
      fireEvent.click(screen.getByTestId('bulk-delete-btn'));

      // Should immediately remove all documents (optimistic)
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith([]);
      });

      // Should restore failed documents
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalledWith([mockDocuments[1]]);
      });
    });
  });

  describe('loading states', () => {
    it('should track loading states correctly', async () => {
      function TestComponent() {
        const operations = useOptimisticDocumentOperations({ showLoadingStates: true });
        
        return (
          <div>
            <button
              onClick={() => operations.optimisticDeleteDocument(
                'project-1',
                mockDocuments[0],
                mockDocuments,
                vi.fn()
              )}
              data-testid="delete-btn"
            >
              Delete
            </button>
            <div data-testid="loading-state">
              {operations.getDocumentLoadingState('doc-1', 'delete') ? 'loading' : 'idle'}
            </div>
          </div>
        );
      }

      render(<TestComponent />);

      // Initial state
      expect(screen.getByTestId('loading-state')).toHaveTextContent('idle');

      // Click delete
      fireEvent.click(screen.getByTestId('delete-btn'));

      // Should show loading
      await waitFor(() => {
        expect(screen.getByTestId('loading-state')).toHaveTextContent('loading');
      });

      // Should clear loading after completion
      await waitFor(() => {
        expect(screen.getByTestId('loading-state')).toHaveTextContent('idle');
      });
    });
  });
});

describe('OptimisticDocumentOperationsProvider', () => {
  it('should provide context to child components', () => {
    function TestChild() {
      const operations = useOptimisticDocumentOperationsContext();
      return <div data-testid="context-available">Available</div>;
    }

    render(
      <OptimisticDocumentOperationsProvider>
        <TestChild />
      </OptimisticDocumentOperationsProvider>
    );

    expect(screen.getByTestId('context-available')).toBeInTheDocument();
  });

  it('should throw error when used outside provider', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function TestChild() {
      useOptimisticDocumentOperationsContext();
      return <div>Should not render</div>;
    }

    expect(() => {
      render(<TestChild />);
    }).toThrow('useOptimisticDocumentOperationsContext must be used within OptimisticDocumentOperationsProvider');

    consoleSpy.mockRestore();
  });
});