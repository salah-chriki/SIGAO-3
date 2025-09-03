import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { uploadDocumentToDao, uploadMultipleDocumentsToDao } from '@/lib/standalone-document-upload';
import type { Document } from '@/lib/types';

// Mock dependencies
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock('@/lib/standalone-document-upload', () => ({
  uploadDocumentToDao: vi.fn(),
  uploadMultipleDocumentsToDao: vi.fn(),
}));

vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ Authorization: 'Bearer test-token' })),
  getApiBaseUrl: vi.fn(() => 'http://localhost:5000/api'),
}));

vi.mock('@/lib/document-category-mapping', () => ({
  mapCategoryToBackend: vi.fn((category) => category),
}));

describe('StandaloneDocumentUploader', () => {
  let mockOnDocumentAdded: ReturnType<typeof vi.fn>;
  let mockOnError: ReturnType<typeof vi.fn>;
  const testDaoId = 'test-dao-123';

  beforeEach(() => {
    mockOnDocumentAdded = vi.fn();
    mockOnError = vi.fn();
    vi.clearAllMocks();
  });

  it('should render upload interface', () => {
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();
    expect(screen.getByText('PDF, DOC, DOCX, XLS, XLSX (Max 10MB)')).toBeInTheDocument();
  });

  it('should handle file selection and add to pending uploads', async () => {
    const user = userEvent.setup();
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Create test file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    // Find and interact with file input
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    // Should show pending upload
    await waitFor(() => {
      expect(screen.getByText('Documents à téléverser')).toBeInTheDocument();
      expect(screen.getByDisplayValue('test-document.pdf')).toBeInTheDocument();
    });
  });

  it('should allow editing document metadata before upload', async () => {
    const user = userEvent.setup();
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    await waitFor(() => {
      expect(screen.getByDisplayValue('test-document.pdf')).toBeInTheDocument();
    });

    // Edit name
    const nameInput = screen.getByDisplayValue('test-document.pdf');
    await user.clear(nameInput);
    await user.type(nameInput, 'nouveau-nom.pdf');

    expect(screen.getByDisplayValue('nouveau-nom.pdf')).toBeInTheDocument();

    // Edit category
    const categorySelect = screen.getByRole('combobox');
    await user.click(categorySelect);
    
    const categoryOption = screen.getByText("Dossier d'Appel d'Offres");
    await user.click(categoryOption);

    // Edit description
    const descriptionInput = screen.getByPlaceholderText('Optionnel');
    await user.type(descriptionInput, 'Description de test');

    expect(screen.getByDisplayValue('Description de test')).toBeInTheDocument();
  });

  it('should upload documents when clicking upload button', async () => {
    const user = userEvent.setup();
    
    // Mock successful upload
    const mockUploadResponse = {
      successful: [{
        success: true,
        document: {
          id: 'doc-123',
          name: 'test-document.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc.pdf'
        } as Document,
        message: 'Document uploaded successfully'
      }],
      failed: []
    };

    (uploadMultipleDocumentsToDao as ReturnType<typeof vi.fn>).mockResolvedValue(mockUploadResponse);
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    // Wait for file to be added to pending
    await waitFor(() => {
      expect(screen.getByText('Téléverser tout')).toBeInTheDocument();
    });

    // Click upload button
    const uploadButton = screen.getByText('Téléverser tout');
    await user.click(uploadButton);

    // Should call upload function
    await waitFor(() => {
      expect(uploadMultipleDocumentsToDao).toHaveBeenCalledWith(
        [{
          file: testFile,
          name: 'test-document.pdf',
          category: 'Autre',
          daoId: testDaoId,
          description: undefined
        }],
        expect.any(Function)
      );
    });

    // Should call onDocumentAdded callback
    expect(mockOnDocumentAdded).toHaveBeenCalledWith(mockUploadResponse.successful[0].document);
  });

  it('should handle upload errors gracefully', async () => {
    const user = userEvent.setup();
    
    // Mock failed upload
    const mockUploadResponse = {
      successful: [],
      failed: [{
        request: {
          file: new File(['content'], 'test.pdf'),
          name: 'test.pdf',
          category: 'Autre' as const,
          daoId: testDaoId
        },
        error: new Error('Upload failed')
      }]
    };

    (uploadMultipleDocumentsToDao as ReturnType<typeof vi.fn>).mockResolvedValue(mockUploadResponse);
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    await waitFor(() => {
      expect(screen.getByText('Téléverser tout')).toBeInTheDocument();
    });

    // Click upload button
    const uploadButton = screen.getByText('Téléverser tout');
    await user.click(uploadButton);

    // Should show error status
    await waitFor(() => {
      expect(screen.getByText('Upload failed')).toBeInTheDocument();
    });

    // Should not call onDocumentAdded for failed upload
    expect(mockOnDocumentAdded).not.toHaveBeenCalled();
  });

  it('should support multiple file uploads', async () => {
    const user = userEvent.setup();
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload multiple files
    const files = [
      new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
      new File(['content2'], 'doc2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    ];

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, files);

    // Should show both files in pending uploads
    await waitFor(() => {
      expect(screen.getByDisplayValue('doc1.pdf')).toBeInTheDocument();
      expect(screen.getByDisplayValue('doc2.docx')).toBeInTheDocument();
    });
  });

  it('should allow removing pending uploads', async () => {
    const user = userEvent.setup();
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    await waitFor(() => {
      expect(screen.getByDisplayValue('test-document.pdf')).toBeInTheDocument();
    });

    // Click remove button
    const removeButton = screen.getByRole('button', { name: /retirer/i });
    await user.click(removeButton);

    // File should be removed
    await waitFor(() => {
      expect(screen.queryByDisplayValue('test-document.pdf')).not.toBeInTheDocument();
    });
  });

  it('should show upload progress during upload', async () => {
    const user = userEvent.setup();
    
    // Mock upload with progress
    let progressCallback: ((completed: number, total: number, currentFile: string) => void) | undefined;
    
    (uploadMultipleDocumentsToDao as ReturnType<typeof vi.fn>).mockImplementation(
      (requests, onProgress) => {
        progressCallback = onProgress;
        return new Promise((resolve) => {
          setTimeout(() => {
            if (progressCallback) {
              progressCallback(0, 1, 'test-document.pdf');
              setTimeout(() => {
                progressCallback!(1, 1, '');
                resolve({
                  successful: [{
                    success: true,
                    document: {
                      id: 'doc-123',
                      name: 'test-document.pdf',
                      category: 'Autre',
                      size: 1024,
                      type: 'application/pdf',
                      url: 'http://example.com/doc.pdf'
                    } as Document,
                    message: 'Success'
                  }],
                  failed: []
                });
              }, 100);
            }
          }, 50);
        });
      }
    );
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    await waitFor(() => {
      expect(screen.getByText('Téléverser tout')).toBeInTheDocument();
    });

    // Click upload
    const uploadButton = screen.getByText('Téléverser tout');
    await user.click(uploadButton);

    // Should show progress
    await waitFor(() => {
      expect(screen.getByText('Téléversement en cours...')).toBeInTheDocument();
    });

    // Wait for completion
    await waitFor(() => {
      expect(mockOnDocumentAdded).toHaveBeenCalled();
    });
  });

  it('should clear completed uploads when clicking clear button', async () => {
    const user = userEvent.setup();
    
    render(
      <StandaloneDocumentUploader
        daoId={testDaoId}
        onDocumentAdded={mockOnDocumentAdded}
        onError={mockOnError}
      />
    );

    // Upload a file first
    const testFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, testFile);

    await waitFor(() => {
      expect(screen.getByText('Nettoyer')).toBeInTheDocument();
    });

    // Click clear button
    const clearButton = screen.getByText('Nettoyer');
    await user.click(clearButton);

    // Should remove pending uploads
    await waitFor(() => {
      expect(screen.queryByText('Documents à téléverser')).not.toBeInTheDocument();
    });
  });
});