/**
 * Integration tests for the complete permission error handling system
 * 
 * Tests the full flow from API errors to UI display
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { PermissionErrorHandler } from '@/components/shared/PermissionErrorHandler';
import { permissionErrorHandler } from '@/lib/api-middleware/permission-interceptor';
import { 
  deleteDocumentWithPermissionHandling,
  updateDocumentWithPermissionHandling,
  bulkDeleteDocumentsWithPermissionHandling
} from '@/lib/api-middleware/document-api-wrapper';

// Mock the API
vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn()
}));

// Mock toast
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

describe('Permission Error Integration', () => {
  beforeEach(() => {
    permissionErrorHandler.clearListeners();
    vi.clearAllMocks();
  });

  afterEach(() => {
    permissionErrorHandler.clearListeners();
  });

  describe('API Error to UI Flow', () => {
    it('should display ownership error when document deletion fails', async () => {
      // Mock API to return 403 error
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 403,
          data: {
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Document ownership required',
            documentId: 'doc-123',
            documentName: 'test-document.pdf'
          }
        },
        status: 403
      });

      // Render the error handler component
      render(<PermissionErrorHandler showAsToast={false} />);

      // Attempt to delete document (this should trigger the error)
      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-123', 'test-document.pdf');
      } catch (error) {
        // Expected to fail
      }

      // Wait for error to be displayed
      await waitFor(() => {
        expect(screen.getByText(/Vous ne pouvez modifier que les documents que vous avez téléchargés/)).toBeInTheDocument();
      });

      // Check that document name is displayed
      expect(screen.getByText(/test-document\.pdf/)).toBeInTheDocument();
    });

    it('should display admin required error for admin actions', async () => {
      // Mock API to return admin required error
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 403,
          data: {
            code: 'ADMIN_PRIVILEGES_REQUIRED',
            message: 'Admin privileges required'
          }
        },
        status: 403
      });

      render(<PermissionErrorHandler showAsToast={false} />);

      // Attempt to update document
      try {
        await updateDocumentWithPermissionHandling('project-1', 'doc-123', { name: 'new-name' });
      } catch (error) {
        // Expected to fail
      }

      await waitFor(() => {
        expect(screen.getByText(/Cette action nécessite des privilèges d'administrateur/)).toBeInTheDocument();
      });
    });

    it('should handle authentication errors', async () => {
      // Mock API to return authentication error
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 401,
          data: {
            code: 'TOKEN_EXPIRED',
            message: 'Token expired'
          }
        },
        status: 401
      });

      render(<PermissionErrorHandler showAsToast={false} />);

      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-123');
      } catch (error) {
        // Expected to fail
      }

      await waitFor(() => {
        expect(screen.getByText(/Votre session a expiré/)).toBeInTheDocument();
      });
    });
  });

  describe('Bulk Operations Error Handling', () => {
    it('should handle mixed success/failure in bulk operations', async () => {
      const { fetchFromApi } = await import('@/lib/api');
      
      // Mock API to succeed for first document, fail for second
      vi.mocked(fetchFromApi)
        .mockResolvedValueOnce({}) // First delete succeeds
        .mockRejectedValueOnce({   // Second delete fails
          response: {
            status: 403,
            data: {
              code: 'DOCUMENT_OWNERSHIP_REQUIRED',
              message: 'Document ownership required'
            }
          },
          status: 403
        });

      render(<PermissionErrorHandler showAsToast={false} />);

      const documents = [
        { id: 'doc-1', name: 'owned-doc.pdf' },
        { id: 'doc-2', name: 'other-doc.pdf' }
      ];

      const result = await bulkDeleteDocumentsWithPermissionHandling('project-1', documents);

      // Check results
      expect(result.successful).toEqual(['doc-1']);
      expect(result.failed).toHaveLength(1);
      expect(result.failed[0].documentId).toBe('doc-2');

      // Check that error is displayed for failed document
      await waitFor(() => {
        expect(screen.getByText(/Vous ne pouvez modifier que les documents que vous avez téléchargés/)).toBeInTheDocument();
      });
    });
  });

  describe('Error Dismissal and Interaction', () => {
    it('should allow dismissing errors', async () => {
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 403,
          data: {
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Document ownership required'
          }
        },
        status: 403
      });

      render(<PermissionErrorHandler showAsToast={false} />);

      // Trigger error
      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-123');
      } catch (error) {
        // Expected to fail
      }

      // Wait for error to appear
      await waitFor(() => {
        expect(screen.getByText(/Vous ne pouvez modifier que les documents/)).toBeInTheDocument();
      });

      // Find and click dismiss button
      const dismissButton = screen.getByTitle('Fermer');
      fireEvent.click(dismissButton);

      // Error should be removed
      await waitFor(() => {
        expect(screen.queryByText(/Vous ne pouvez modifier que les documents/)).not.toBeInTheDocument();
      });
    });

    it('should show retry button for authentication errors', async () => {
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 401,
          data: {
            code: 'TOKEN_EXPIRED',
            message: 'Token expired'
          }
        },
        status: 401
      });

      const mockRetry = vi.fn();
      render(<PermissionErrorHandler showAsToast={false} onRetry={mockRetry} />);

      // Trigger error
      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-123');
      } catch (error) {
        // Expected to fail
      }

      // Wait for error and retry button
      await waitFor(() => {
        expect(screen.getByTitle('Réessayer')).toBeInTheDocument();
      });

      // Click retry
      const retryButton = screen.getByTitle('Réessayer');
      fireEvent.click(retryButton);

      expect(mockRetry).toHaveBeenCalled();
    });
  });

  describe('Multiple Errors Management', () => {
    it('should display multiple errors and allow clearing all', async () => {
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 403,
          data: {
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Document ownership required'
          }
        },
        status: 403
      });

      render(<PermissionErrorHandler showAsToast={false} maxErrors={3} />);

      // Trigger multiple errors
      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-1');
      } catch (error) {}

      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-2');
      } catch (error) {}

      // Wait for multiple errors to appear
      await waitFor(() => {
        const errorMessages = screen.getAllByText(/Vous ne pouvez modifier que les documents/);
        expect(errorMessages).toHaveLength(2);
      });

      // Should show clear all button
      expect(screen.getByText(/Tout effacer \(2\)/)).toBeInTheDocument();

      // Click clear all
      const clearAllButton = screen.getByText(/Tout effacer \(2\)/);
      fireEvent.click(clearAllButton);

      // All errors should be cleared
      await waitFor(() => {
        expect(screen.queryByText(/Vous ne pouvez modifier que les documents/)).not.toBeInTheDocument();
      });
    });
  });

  describe('Auto-dismiss Functionality', () => {
    it('should auto-dismiss errors after timeout', async () => {
      const { fetchFromApi } = await import('@/lib/api');
      vi.mocked(fetchFromApi).mockRejectedValue({
        response: {
          status: 403,
          data: {
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Document ownership required'
          }
        },
        status: 403
      });

      // Use fake timers
      vi.useFakeTimers();

      render(<PermissionErrorHandler showAsToast={false} autoDismissTimeout={5000} />);

      // Trigger error
      try {
        await deleteDocumentWithPermissionHandling('project-1', 'doc-123');
      } catch (error) {}

      // Error should appear
      await waitFor(() => {
        expect(screen.getByText(/Vous ne pouvez modifier que les documents/)).toBeInTheDocument();
      });

      // Fast-forward time
      vi.advanceTimersByTime(5000);

      // Error should be auto-dismissed
      await waitFor(() => {
        expect(screen.queryByText(/Vous ne pouvez modifier que les documents/)).not.toBeInTheDocument();
      });

      vi.useRealTimers();
    });
  });
});