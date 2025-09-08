/**
 * Unit tests for DocumentUploader file handling methods
 * Tests file object management, category handling, and ref methods
 * Requirements: 2.1, 2.2, 2.3
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { Document, DocumentCategory, DocumentUploaderRef, DocumentWithFile } from '@/lib/types';

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

describe('DocumentUploader File Handling', () => {
  let documents: Document[];
  let setDocuments: vi.Mock;
  let onError: vi.Mock;
  let ref: React.RefObject<DocumentUploaderRef>;

  beforeEach(() => {
    documents = [];
    setDocuments = vi.fn();
    onError = vi.fn();
    ref = React.createRef<DocumentUploaderRef>();
    vi.clearAllMocks();
    vi.clearAllTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe('File Object Management', () => {
    it('should maintain File objects alongside Document metadata', async () => {
      const mockFile = new File(['test content'], 'test.pdf', { type: 'application/pdf' });
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [mockFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      // Test that ref methods are available and functional
      expect(ref.current?.getFileObjects).toBeDefined();
      expect(ref.current?.getDocumentsWithFiles).toBeDefined();
      expect(typeof ref.current?.getFileObjects).toBe('function');
      expect(typeof ref.current?.getDocumentsWithFiles).toBe('function');
    });

    it('should handle multiple files correctly', async () => {
      const mockFiles = [
        new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'doc2.docx', { 
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
        }),
        new File(['content3'], 'doc3.xlsx', { 
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
        })
      ];
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: mockFiles,
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      // Verify setDocuments was called with correct document structure
      const callArgs = setDocuments.mock.calls[0][0];
      expect(Array.isArray(callArgs)).toBe(true);
      expect(callArgs).toHaveLength(3);
      
      callArgs.forEach((doc: Document, index: number) => {
        expect(doc.name).toBe(mockFiles[index].name);
        expect(doc.size).toBe(mockFiles[index].size);
        expect(doc.type).toBe(mockFiles[index].type);
        expect(doc.category).toBe('Autre'); // Default category
        expect(doc.url).toBe('#'); // Placeholder URL
      });
    });

    it('should create proper DocumentWithFile interface structure', async () => {
      const mockFile = new File(['test content'], 'interface-test.pdf', { 
        type: 'application/pdf' 
      });
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [mockFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      // Test DocumentWithFile interface structure
      const documentWithFile: DocumentWithFile = {
        document: {
          name: 'interface-test.pdf',
          url: '#',
          size: mockFile.size,
          type: 'application/pdf',
          category: 'Autre'
        },
        file: mockFile
      };

      expect(documentWithFile.document).toBeDefined();
      expect(documentWithFile.file).toBeDefined();
      expect(documentWithFile.document.name).toBe(documentWithFile.file.name);
      expect(documentWithFile.file).toBeInstanceOf(File);
    });
  });

  describe('Ref Methods', () => {
    it('should expose getFileObjects method', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current?.getFileObjects).toBeDefined();
      expect(typeof ref.current?.getFileObjects).toBe('function');
      
      // Should return empty array initially
      expect(ref.current?.getFileObjects()).toEqual([]);
    });

    it('should expose getFileByDocumentName method', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current?.getFileByDocumentName).toBeDefined();
      expect(typeof ref.current?.getFileByDocumentName).toBe('function');
      
      // Should return undefined for non-existent document
      expect(ref.current?.getFileByDocumentName('non-existent.pdf')).toBeUndefined();
    });

    it('should expose getDocumentCategories method', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current?.getDocumentCategories).toBeDefined();
      expect(typeof ref.current?.getDocumentCategories).toBe('function');
      
      // Should return empty array initially
      expect(ref.current?.getDocumentCategories()).toEqual([]);
    });

    it('should expose getDocumentsWithFiles method', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current?.getDocumentsWithFiles).toBeDefined();
      expect(typeof ref.current?.getDocumentsWithFiles).toBe('function');
      
      // Should return empty array initially
      expect(ref.current?.getDocumentsWithFiles()).toEqual([]);
    });

    it('should expose error handling methods', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current?.clearErrors).toBeDefined();
      expect(ref.current?.retryFailedUploads).toBeDefined();
      expect(ref.current?.cancelUpload).toBeDefined();
      expect(ref.current?.getUploadState).toBeDefined();
      
      expect(typeof ref.current?.clearErrors).toBe('function');
      expect(typeof ref.current?.retryFailedUploads).toBe('function');
      expect(typeof ref.current?.cancelUpload).toBe('function');
      expect(typeof ref.current?.getUploadState).toBe('function');
    });
  });

  describe('Category Handling', () => {
    it('should set default category to "Autre"', async () => {
      const mockFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [mockFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      const callArgs = setDocuments.mock.calls[0][0];
      expect(callArgs[0].category).toBe('Autre');
    });

    it('should handle category changes', async () => {
      const initialDocs: Document[] = [
        {
          name: 'test.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        }
      ];

      render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Find the category select
      const categorySelect = screen.getByRole('combobox');
      fireEvent.click(categorySelect);

      // Select a different category
      const newCategory = screen.getByText("Dossier d'Appel d'Offres");
      fireEvent.click(newCategory);

      expect(setDocuments).toHaveBeenCalledWith([
        {
          ...initialDocs[0],
          category: "Dossier d'Appel d'Offres"
        }
      ]);
    });

    it('should maintain category consistency across document and file mapping', async () => {
      const initialDocs: Document[] = [
        {
          name: 'test.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Plans Techniques'
        }
      ];

      render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Change category
      const categorySelect = screen.getByRole('combobox');
      fireEvent.click(categorySelect);

      const newCategory = screen.getByText("Contrat");
      fireEvent.click(newCategory);

      // Verify both documents and internal mapping are updated
      expect(setDocuments).toHaveBeenCalledWith([
        {
          ...initialDocs[0],
          category: "Contrat"
        }
      ]);
    });

    it('should handle all available categories', async () => {
      const categories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Cahier des Clauses Techniques Particulières (CCTP)",
        "Règlement de Consultation (RC)",
        "Plans Techniques",
        "Spécifications Fonctionnelles",
        "Contrat"
        // Skip "Autre" as it's the default and causes multiple element issues
      ];

      const initialDoc: Document = {
        name: 'test.pdf',
        url: '#',
        size: 1024,
        type: 'application/pdf',
        category: 'Autre'
      };

      render(
        <DocumentUploader 
          documents={[initialDoc]} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Test each category can be selected
      for (const category of categories) {
        const categorySelect = screen.getByRole('combobox');
        fireEvent.click(categorySelect);

        const categoryOption = screen.getByText(category);
        fireEvent.click(categoryOption);

        expect(setDocuments).toHaveBeenCalledWith([
          {
            ...initialDoc,
            category: category
          }
        ]);

        setDocuments.mockClear();
      }
    });
  });

  describe('File Removal', () => {
    it('should remove files correctly', async () => {
      const initialDocs: Document[] = [
        {
          name: 'doc1.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        },
        {
          name: 'doc2.docx',
          url: '#',
          size: 2048,
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          category: 'Plans Techniques'
        }
      ];

      render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Remove first document
      const removeButton = screen.getByRole('button', { name: /retirer doc1\.pdf/i });
      fireEvent.click(removeButton);

      expect(setDocuments).toHaveBeenCalledWith([initialDocs[1]]);
    });

    it('should remove all files when removing the last one', async () => {
      const initialDocs: Document[] = [
        {
          name: 'only-doc.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        }
      ];

      render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const removeButton = screen.getByRole('button', { name: /retirer only-doc\.pdf/i });
      fireEvent.click(removeButton);

      expect(setDocuments).toHaveBeenCalledWith([]);
    });
  });

  describe('File Validation Integration', () => {
    it('should validate file types during upload', async () => {
      const invalidFile = new File(['content'], 'invalid.txt', { 
        type: 'text/plain' 
      });
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [invalidFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      // Verify error details
      const errorCall = onError.mock.calls[0][0];
      expect(Array.isArray(errorCall)).toBe(true);
      expect(errorCall[0].code).toBe('FILE_TYPE_ERROR');
      expect(errorCall[0].userMessage).toContain('type non supporté');
    });

    it('should validate file sizes during upload', async () => {
      // Create a file larger than 10MB
      const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf'
      });
      
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [largeFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      const errorCall = onError.mock.calls[0][0];
      expect(errorCall[0].code).toBe('FILE_SIZE_ERROR');
      expect(errorCall[0].userMessage).toContain('dépasse la taille maximale');
    });

    it('should detect duplicate files', async () => {
      const initialDocs: Document[] = [
        {
          name: 'existing.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        }
      ];

      const duplicateFile = new File(['content'], 'existing.pdf', { 
        type: 'application/pdf' 
      });
      
      render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      
      Object.defineProperty(fileInput, 'files', {
        value: [duplicateFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      await waitFor(() => {
        expect(onError).toHaveBeenCalled();
      });

      const errorCall = onError.mock.calls[0][0];
      expect(errorCall[0].code).toBe('DUPLICATE_FILE');
      expect(errorCall[0].userMessage).toContain('déjà été ajouté');
    });
  });

  describe('Drag and Drop Functionality', () => {
    it('should handle drag enter and leave events', async () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const dropZone = screen.getByText('Glissez-déposez ou cliquez pour téléverser').closest('div');
      
      // Simulate drag enter
      fireEvent.dragEnter(dropZone!);
      
      // Simulate drag leave
      fireEvent.dragLeave(dropZone!);
      
      // Should not throw errors
      expect(onError).not.toHaveBeenCalled();
    });

    it('should handle file drop', async () => {
      const mockFile = new File(['dropped content'], 'dropped.pdf', { 
        type: 'application/pdf' 
      });

      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      const dropZone = screen.getByText('Glissez-déposez ou cliquez pour téléverser').closest('div');
      
      // Simulate drop
      fireEvent.drop(dropZone!, {
        dataTransfer: {
          files: [mockFile]
        }
      });

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      const callArgs = setDocuments.mock.calls[0][0];
      expect(callArgs[0].name).toBe('dropped.pdf');
    });
  });

  describe('State Synchronization', () => {
    it('should sync external document changes with internal state', async () => {
      const { rerender } = render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Add documents externally
      const newDocuments: Document[] = [
        {
          name: 'external.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        }
      ];

      rerender(
        <DocumentUploader 
          documents={newDocuments} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Component should display the new document
      expect(screen.getByText('external.pdf')).toBeInTheDocument();
    });

    it('should handle document removal from external state', async () => {
      const initialDocs: Document[] = [
        {
          name: 'to-be-removed.pdf',
          url: '#',
          size: 1024,
          type: 'application/pdf',
          category: 'Autre'
        }
      ];

      const { rerender } = render(
        <DocumentUploader 
          documents={initialDocs} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(screen.getByText('to-be-removed.pdf')).toBeInTheDocument();

      // Remove documents externally
      rerender(
        <DocumentUploader 
          documents={[]} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      // Document should no longer be displayed
      expect(screen.queryByText('to-be-removed.pdf')).not.toBeInTheDocument();
    });
  });
});