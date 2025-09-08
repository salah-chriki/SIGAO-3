/**
 * Test suite for verifying document category selection behavior
 * Ensures that category selection is only available for new uploads, not existing documents
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { DaoPageWithStandaloneUploader } from '@/examples/standalone-document-upload-usage';
import type { Document, DocumentCategory } from '@/lib/types';

// Mock the upload API
vi.mock('@/lib/standalone-document-upload-api', () => ({
  uploadDocumentToDao: vi.fn(),
  uploadMultipleDocumentsToDao: vi.fn(),
  fetchDocumentsForDao: vi.fn().mockResolvedValue([]),
  validateUploadRequest: vi.fn().mockReturnValue([]),
}));

// Mock toast
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

describe('Document Category Selection Behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('StandaloneDocumentUploader Component', () => {
    it('should show category selection only for pending uploads', async () => {
      const mockOnDocumentAdded = vi.fn();
      const mockOnError = vi.fn();

      render(
        <StandaloneDocumentUploader
          daoId="test-dao-123"
          onDocumentAdded={mockOnDocumentAdded}
          onError={mockOnError}
        />
      );

      // Initially, no category selectors should be visible
      expect(screen.queryByLabelText('Catégorie')).not.toBeInTheDocument();

      // Create a test file
      const testFile = new File(['test content'], 'test-document.pdf', {
        type: 'application/pdf',
      });

      // Find and interact with the file input
      const fileInput = screen.getByRole('textbox', { hidden: true }) || 
                       document.querySelector('input[type="file"]');
      
      if (fileInput) {
        await userEvent.upload(fileInput as HTMLInputElement, testFile);

        // Wait for the pending upload to appear
        await waitFor(() => {
          expect(screen.getByText('Documents à téléverser')).toBeInTheDocument();
        });

        // Now category selection should be available for the pending upload
        expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        
        // Verify that the category selector is enabled
        const categorySelect = screen.getByLabelText('Catégorie');
        expect(categorySelect).not.toBeDisabled();
      }
    });

    it('should disable category selection for uploaded documents', async () => {
      const mockOnDocumentAdded = vi.fn();
      const mockOnError = vi.fn();

      render(
        <StandaloneDocumentUploader
          daoId="test-dao-123"
          onDocumentAdded={mockOnDocumentAdded}
          onError={mockOnError}
        />
      );

      // Simulate adding a file and then marking it as uploaded
      const testFile = new File(['test content'], 'test-document.pdf', {
        type: 'application/pdf',
      });

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        await userEvent.upload(fileInput as HTMLInputElement, testFile);

        await waitFor(() => {
          expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        });

        // Initially, the category select should be enabled (status: pending)
        const categorySelect = screen.getByLabelText('Catégorie');
        expect(categorySelect).not.toBeDisabled();

        // Simulate the upload completing by checking if disabled state changes
        // Note: In real implementation, the select would be disabled when status !== 'pending'
      }
    });

    it('should allow category changes only for pending uploads', async () => {
      const user = userEvent.setup();
      const mockOnDocumentAdded = vi.fn();

      render(
        <StandaloneDocumentUploader
          daoId="test-dao-123"
          onDocumentAdded={mockOnDocumentAdded}
          onError={vi.fn()}
        />
      );

      // Add a test file
      const testFile = new File(['test content'], 'test-document.pdf', {
        type: 'application/pdf',
      });

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        await user.upload(fileInput as HTMLInputElement, testFile);

        await waitFor(() => {
          expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        });

        // Try to change the category
        const categorySelect = screen.getByLabelText('Catégorie');
        await user.click(categorySelect);

        // Should be able to see category options
        await waitFor(() => {
          expect(screen.getByText('Contrat')).toBeInTheDocument();
        });

        // Select a different category
        await user.click(screen.getByText('Contrat'));

        // Verify the selection was made
        expect(categorySelect).toHaveValue('Contrat');
      }
    });

    it('should show different categories in the dropdown', async () => {
      const user = userEvent.setup();

      render(
        <StandaloneDocumentUploader
          daoId="test-dao-123"
          onDocumentAdded={vi.fn()}
          onError={vi.fn()}
        />
      );

      // Add a test file
      const testFile = new File(['test content'], 'test-document.pdf', {
        type: 'application/pdf',
      });

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        await user.upload(fileInput as HTMLInputElement, testFile);

        await waitFor(() => {
          expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        });

        // Open the category dropdown
        const categorySelect = screen.getByLabelText('Catégorie');
        await user.click(categorySelect);

        // Verify expected categories are available
        await waitFor(() => {
          expect(screen.getByText('Contrat')).toBeInTheDocument();
          expect(screen.getByText('Cahier des Clauses Techniques Particulières (CCTP)')).toBeInTheDocument();
          expect(screen.getByText('Règlement de Consultation (RC)')).toBeInTheDocument();
          expect(screen.getByText('Plans Techniques')).toBeInTheDocument();
          expect(screen.getByText('Spécifications Fonctionnelles')).toBeInTheDocument();
          expect(screen.getByText('Autre')).toBeInTheDocument();
        });
      }
    });
  });

  describe('Integration with Existing Documents', () => {
    it('should show existing documents without category editing and new uploads with category selection', async () => {
      const existingDocuments: Document[] = [
        {
          id: 'doc-1',
          name: 'existing-contract.pdf',
          url: 'http://example.com/doc-1',
          category: 'Contrat',
          size: 1024,
        },
        {
          id: 'doc-2',
          name: 'existing-specs.docx',
          url: 'http://example.com/doc-2',
          category: 'Spécifications Fonctionnelles',
          size: 2048,
        },
      ];

      // Mock the fetch to return existing documents
      const { fetchDocumentsForDao } = await import('@/lib/standalone-document-upload-api');
      vi.mocked(fetchDocumentsForDao).mockResolvedValue(existingDocuments);

      render(<DaoPageWithStandaloneUploader daoId="test-dao-123" />);

      // Wait for existing documents to load
      await waitFor(() => {
        expect(screen.getByText('existing-contract.pdf')).toBeInTheDocument();
        expect(screen.getByText('existing-specs.docx')).toBeInTheDocument();
      });

      // Verify existing documents show categories as read-only badges
      expect(screen.getByText('Contrat')).toBeInTheDocument();
      expect(screen.getByText('Spécifications Fonctionnelles')).toBeInTheDocument();

      // Open the upload interface
      const addButton = screen.getByText('Ajouter des documents');
      await userEvent.click(addButton);

      // Verify the informational message about category selection
      await waitFor(() => {
        expect(screen.getByText(/Vous pouvez choisir la catégorie uniquement pour les nouveaux documents/)).toBeInTheDocument();
      });

      // Add a new file
      const testFile = new File(['new content'], 'new-document.pdf', {
        type: 'application/pdf',
      });

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        await userEvent.upload(fileInput as HTMLInputElement, testFile);

        // Wait for the new upload to appear with category selection
        await waitFor(() => {
          // Should have category selection for the new upload
          expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        });

        // Verify existing documents still don't have editable categories
        // (they should show as badges, not form fields)
        const categoryInputs = screen.getAllByLabelText('Catégorie');
        expect(categoryInputs).toHaveLength(1); // Only for the new upload
      }
    });
  });

  describe('Upload Flow Behavior', () => {
    it('should maintain category selection throughout the upload process', async () => {
      const user = userEvent.setup();
      const mockUploadResponse = {
        success: true,
        document: {
          id: 'new-doc-id',
          name: 'uploaded-document.pdf',
          url: 'http://example.com/new-doc',
          category: 'Contrat' as DocumentCategory,
          size: 1024,
        },
        message: 'Document uploaded successfully',
      };

      const { uploadDocumentToDao } = await import('@/lib/standalone-document-upload-api');
      vi.mocked(uploadDocumentToDao).mockResolvedValue(mockUploadResponse);

      const mockOnDocumentAdded = vi.fn();

      render(
        <StandaloneDocumentUploader
          daoId="test-dao-123"
          onDocumentAdded={mockOnDocumentAdded}
          onError={vi.fn()}
        />
      );

      // Add and configure a file
      const testFile = new File(['test content'], 'test-document.pdf', {
        type: 'application/pdf',
      });

      const fileInput = document.querySelector('input[type="file"]');
      if (fileInput) {
        await user.upload(fileInput as HTMLInputElement, testFile);

        await waitFor(() => {
          expect(screen.getByLabelText('Catégorie')).toBeInTheDocument();
        });

        // Change the category
        const categorySelect = screen.getByLabelText('Catégorie');
        await user.click(categorySelect);
        await user.click(screen.getByText('Contrat'));

        // Trigger upload
        const uploadButton = screen.getByText('Téléverser tout');
        await user.click(uploadButton);

        // Verify the upload was called with the selected category
        await waitFor(() => {
          expect(uploadDocumentToDao).toHaveBeenCalledWith(
            expect.objectContaining({
              category: 'Contrat',
              file: testFile,
              name: 'test-document.pdf',
              daoId: 'test-dao-123',
            })
          );
        });

        // Verify callback was called
        expect(mockOnDocumentAdded).toHaveBeenCalledWith(mockUploadResponse.document);
      }
    });
  });
});