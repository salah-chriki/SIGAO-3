/**
 * Comprehensive unit tests for document upload functionality
 * Tests DocumentUploader file handling, FormData preparation, category mapping, and error handling
 * Requirements: 1.1, 2.1, 4.1
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { DocumentUploader } from '@/components/shared/document-uploader';
import { prepareFormData, isValidProjectFormData, extractProjectFromFormData, extractFilesFromFormData, extractCategoriesFromFormData, validateProjectFormData } from '@/lib/form-data-utils';
import { mapCategoryToBackend, mapCategoriesToBackend, isValidFrontendCategory, validateAndMapCategoriesToBackend } from '@/lib/document-category-mapping';
import { validateFile, validateFiles, formatMultipleErrors, categorizeError } from '@/lib/error-handling';
import type { Document, DocumentCategory, DocumentUploaderRef, DocumentWithFile } from '@/lib/types';
import type { Project } from '@/models/project';

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

describe('Document Upload Functionality - Comprehensive Tests', () => {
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
    });

    afterEach(() => {
      vi.clearAllTimers();
    });

    it('should maintain File objects alongside Document metadata', async () => {
      const mockFile = new File(['test content'], 'test-document.pdf', { 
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
      
      // Simulate file selection
      Object.defineProperty(fileInput, 'files', {
        value: [mockFile],
        writable: false,
      });

      fireEvent.change(fileInput);

      // Wait for async processing
      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });

      // Verify ref methods are available
      expect(ref.current?.getFileObjects).toBeDefined();
      expect(ref.current?.getDocumentsWithFiles).toBeDefined();
      expect(ref.current?.getFileByDocumentName).toBeDefined();
      expect(ref.current?.getDocumentCategories).toBeDefined();
    });

    it('should handle multiple file uploads correctly', async () => {
      const mockFiles = [
        new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'doc2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        new File(['content3'], 'doc3.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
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

      // Verify setDocuments was called with correct structure
      const callArgs = setDocuments.mock.calls[0][0];
      expect(Array.isArray(callArgs)).toBe(true);
      expect(callArgs).toHaveLength(3);
      
      // Verify each document has correct properties
      callArgs.forEach((doc: Document, index: number) => {
        expect(doc.name).toBe(mockFiles[index].name);
        expect(doc.size).toBe(mockFiles[index].size);
        expect(doc.type).toBe(mockFiles[index].type);
        expect(doc.category).toBe('Autre'); // Default category
      });
    });

    it('should handle file removal correctly', async () => {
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

      // Find and click remove button
      const removeButton = screen.getByRole('button', { name: /retirer test\.pdf/i });
      fireEvent.click(removeButton);

      expect(setDocuments).toHaveBeenCalledWith([]);
    });

    it('should handle category changes correctly', async () => {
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

    it('should validate files and show errors', async () => {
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

      // Verify error was called with correct error details
      const errorCall = onError.mock.calls[0][0];
      expect(Array.isArray(errorCall)).toBe(true);
      expect(errorCall[0].code).toBe('FILE_TYPE_ERROR');
    });

    it('should handle drag and drop functionality', async () => {
      const mockFile = new File(['content'], 'dropped.pdf', { 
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
      
      // Simulate drag enter
      fireEvent.dragEnter(dropZone!, {
        dataTransfer: {
          files: [mockFile]
        }
      });

      // Simulate drop
      fireEvent.drop(dropZone!, {
        dataTransfer: {
          files: [mockFile]
        }
      });

      await waitFor(() => {
        expect(setDocuments).toHaveBeenCalled();
      });
    });

    it('should expose correct methods through ref', () => {
      render(
        <DocumentUploader 
          documents={documents} 
          setDocuments={setDocuments}
          onError={onError}
          ref={ref}
        />
      );

      expect(ref.current).toBeDefined();
      expect(typeof ref.current?.getFileObjects).toBe('function');
      expect(typeof ref.current?.getFileByDocumentName).toBe('function');
      expect(typeof ref.current?.getDocumentCategories).toBe('function');
      expect(typeof ref.current?.getDocumentsWithFiles).toBe('function');
      expect(typeof ref.current?.clearErrors).toBe('function');
      expect(typeof ref.current?.retryFailedUploads).toBe('function');
      expect(typeof ref.current?.cancelUpload).toBe('function');
      expect(typeof ref.current?.getUploadState).toBe('function');
    });
  });

  describe('FormData Preparation Logic', () => {
    const mockProject: Project = {
      id: 'test-id',
      name: 'Test Project',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'ELABORATION',
      dao: {
        title: 'Test DAO',
        description: 'Test Description',
        estimatedBudget: 100000,
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    it('should prepare FormData with correct structure', () => {
      const files = [
        new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'doc2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      ];
      const categories = ['DossierAppelOffres', 'PlansTechniques'];

      const formData = prepareFormData({
        project: mockProject,
        files,
        categories
      });

      expect(formData).toBeInstanceOf(FormData);
      expect(formData.has('ProjectData')).toBe(true);
      expect(formData.has('Documents')).toBe(true);
      expect(formData.has('DocumentCategories')).toBe(true);
    });

    it('should validate FormData parameters', () => {
      expect(() => {
        prepareFormData({
          project: null as any,
          files: [],
          categories: []
        });
      }).toThrow('Project data is required');

      expect(() => {
        prepareFormData({
          project: mockProject,
          files: 'not-array' as any,
          categories: []
        });
      }).toThrow('Files must be provided as an array');

      expect(() => {
        prepareFormData({
          project: mockProject,
          files: [],
          categories: 'not-array' as any
        });
      }).toThrow('Categories must be provided as an array');

      expect(() => {
        prepareFormData({
          project: mockProject,
          files: [new File([''], 'test.pdf')],
          categories: []
        });
      }).toThrow('Number of files must match number of categories');
    });

    it('should validate File objects in array', () => {
      expect(() => {
        prepareFormData({
          project: mockProject,
          files: ['not-a-file'] as any,
          categories: ['Autre']
        });
      }).toThrow('All file array elements must be File objects');
    });

    it('should correctly serialize project data as JSON', () => {
      const files = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      const categories = ['Autre'];

      const formData = prepareFormData({
        project: mockProject,
        files,
        categories
      });

      const projectData = formData.get('ProjectData') as string;
      const parsedProject = JSON.parse(projectData);
      
      expect(parsedProject.name).toBe(mockProject.name);
      expect(parsedProject.id).toBe(mockProject.id);
    });

    it('should validate FormData structure', () => {
      const validFormData = new FormData();
      validFormData.append('ProjectData', JSON.stringify(mockProject));
      validFormData.append('Documents', new File([''], 'test.pdf'));
      validFormData.append('DocumentCategories', JSON.stringify(['Autre']));

      expect(isValidProjectFormData(validFormData)).toBe(true);

      const invalidFormData = new FormData();
      invalidFormData.append('ProjectData', JSON.stringify(mockProject));
      // Missing Documents and DocumentCategories

      expect(isValidProjectFormData(invalidFormData)).toBe(false);
    });

    it('should extract data from FormData correctly', () => {
      const files = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      const categories = ['Autre'];

      const formData = prepareFormData({
        project: mockProject,
        files,
        categories
      });

      const extractedProject = extractProjectFromFormData(formData);
      const extractedFiles = extractFilesFromFormData(formData);
      const extractedCategories = extractCategoriesFromFormData(formData);

      expect(extractedProject.name).toBe(mockProject.name);
      expect(extractedFiles).toHaveLength(1);
      expect(extractedFiles[0].name).toBe('test.pdf');
      expect(extractedCategories).toEqual(['Autre']);
    });

    it('should validate complete FormData', () => {
      const files = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      const categories = ['Autre'];

      const formData = prepareFormData({
        project: mockProject,
        files,
        categories
      });

      const validation = validateProjectFormData(formData);
      expect(validation.isValid).toBe(true);
      expect(validation.error).toBeUndefined();
    });
  });

  describe('Category Mapping Utilities', () => {
    it('should map frontend categories to backend correctly', () => {
      expect(mapCategoryToBackend("Dossier d'Appel d'Offres")).toBe("DossierAppelOffres");
      expect(mapCategoryToBackend("Cahier des Clauses Techniques Particulières (CCTP)")).toBe("CahierClausesTechniquesParticulieres");
      expect(mapCategoryToBackend("Autre")).toBe("Autre");
    });

    it('should map arrays of categories correctly', () => {
      const frontendCategories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Plans Techniques",
        "Autre"
      ];

      const backendCategories = mapCategoriesToBackend(frontendCategories);
      
      expect(backendCategories).toEqual([
        "DossierAppelOffres",
        "PlansTechniques", 
        "Autre"
      ]);
    });

    it('should validate frontend categories', () => {
      expect(isValidFrontendCategory("Dossier d'Appel d'Offres")).toBe(true);
      expect(isValidFrontendCategory("Invalid Category")).toBe(false);
      expect(isValidFrontendCategory("")).toBe(false);
    });

    it('should validate and map mixed categories', () => {
      const mixedCategories = [
        "Dossier d'Appel d'Offres", // Valid
        "Invalid Category",         // Invalid
        "Plans Techniques",         // Valid
        ""                         // Invalid
      ];

      const result = validateAndMapCategoriesToBackend(mixedCategories);
      
      expect(result).toEqual([
        "DossierAppelOffres",
        "Autre",
        "PlansTechniques", 
        "Autre"
      ]);
    });

    it('should handle empty category arrays', () => {
      expect(mapCategoriesToBackend([])).toEqual([]);
      expect(validateAndMapCategoriesToBackend([])).toEqual([]);
    });
  });

  describe('Error Handling Scenarios', () => {
    it('should validate file size limits', () => {
      const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf'
      });

      const error = validateFile(largeFile);
      
      expect(error).not.toBeNull();
      expect(error?.code).toBe('FILE_SIZE_ERROR');
      expect(error?.retryable).toBe(false);
      expect(error?.userMessage).toContain('dépasse la taille maximale');
    });

    it('should validate file types', () => {
      const invalidFile = new File(['content'], 'document.txt', {
        type: 'text/plain'
      });

      const error = validateFile(invalidFile);
      
      expect(error).not.toBeNull();
      expect(error?.code).toBe('FILE_TYPE_ERROR');
      expect(error?.retryable).toBe(false);
      expect(error?.userMessage).toContain('type non supporté');
    });

    it('should detect duplicate files', () => {
      const files = [
        new File(['content1'], 'document.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'document.pdf', { type: 'application/pdf' })
      ];

      const errors = validateFiles(files);
      
      expect(errors).toHaveLength(1);
      expect(errors[0].code).toBe('DUPLICATE_FILE');
      expect(errors[0].userMessage).toContain('déjà été ajouté');
    });

    it('should validate multiple files with various errors', () => {
      const files = [
        new File(['content'], 'valid.pdf', { type: 'application/pdf' }),
        new File(['content'], 'invalid.txt', { type: 'text/plain' }),
        new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', { type: 'application/pdf' }),
        new File(['content'], 'valid.pdf', { type: 'application/pdf' }) // Duplicate
      ];

      const errors = validateFiles(files);
      
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some(e => e.code === 'FILE_TYPE_ERROR')).toBe(true);
      expect(errors.some(e => e.code === 'FILE_SIZE_ERROR')).toBe(true);
      expect(errors.some(e => e.code === 'DUPLICATE_FILE')).toBe(true);
    });

    it('should format multiple errors correctly', () => {
      const errors = [
        {
          code: 'FILE_SIZE_ERROR',
          message: 'File too large',
          userMessage: 'Le fichier "large.pdf" dépasse la taille maximale.',
          retryable: false
        },
        {
          code: 'FILE_TYPE_ERROR', 
          message: 'Invalid type',
          userMessage: 'Le fichier "invalid.txt" a un type non supporté.',
          retryable: false
        }
      ];

      const formatted = formatMultipleErrors(errors);
      
      expect(formatted).toContain('dépasse la taille maximale');
      expect(formatted).toContain('type non supporté');
    });

    it('should categorize different error types', () => {
      const networkError = categorizeError(new Error('Failed to fetch'));
      expect(networkError.code).toBe('NETWORK_ERROR');
      expect(networkError.retryable).toBe(true);

      const authError = categorizeError(new Error('401 Unauthorized'));
      expect(authError.code).toBe('AUTH_ERROR');
      expect(authError.retryable).toBe(false);

      const serverError = categorizeError(new Error('500 Internal Server Error'));
      expect(serverError.code).toBe('SERVER_ERROR');
      expect(serverError.retryable).toBe(true);

      const unknownError = categorizeError(new Error('Unknown error'));
      expect(unknownError.code).toBe('UNKNOWN_ERROR');
      expect(unknownError.retryable).toBe(false);
    });

    it('should handle non-Error objects in categorization', () => {
      const stringError = categorizeError('String error');
      expect(stringError.code).toBe('UNKNOWN_ERROR');
      expect(stringError.userMessage).toBe('Une erreur inattendue est survenue.');

      const objectError = categorizeError({ message: 'Object error' });
      expect(objectError.code).toBe('UNKNOWN_ERROR');
    });

    it('should format empty error arrays', () => {
      expect(formatMultipleErrors([])).toBe('');
    });

    it('should format single error correctly', () => {
      const error = {
        code: 'FILE_SIZE_ERROR',
        message: 'File too large',
        userMessage: 'Le fichier est trop volumineux.',
        retryable: false
      };

      expect(formatMultipleErrors([error])).toBe('Le fichier est trop volumineux.');
    });
  });

  describe('Integration Tests', () => {
    it('should handle complete document upload workflow', async () => {
      const documents: Document[] = [];
      const setDocuments = vi.fn();
      const onError = vi.fn();
      const ref = React.createRef<DocumentUploaderRef>();

      const mockFiles = [
        new File(['content1'], 'dao.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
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

      // Verify the complete workflow
      expect(onError).not.toHaveBeenCalled(); // No errors for valid files
      expect(setDocuments).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            name: 'dao.pdf',
            type: 'application/pdf',
            category: 'Autre'
          }),
          expect.objectContaining({
            name: 'cctp.docx',
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            category: 'Autre'
          })
        ])
      );
    });

    it('should integrate FormData preparation with category mapping', () => {
      const mockProject: Project = {
        id: 'test-id',
        name: 'Integration Test Project',
        initiatorId: 'user-1',
        initiatorName: 'Test User',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: 'ELABORATION',
        dao: {
          title: 'Test DAO',
          description: 'Test Description',
          estimatedBudget: 100000,
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const files = [
        new File(['content1'], 'dao.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      ];

      const frontendCategories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Cahier des Clauses Techniques Particulières (CCTP)"
      ];

      // Map categories to backend format
      const backendCategories = mapCategoriesToBackend(frontendCategories);
      
      // Prepare FormData
      const formData = prepareFormData({
        project: mockProject,
        files,
        categories: backendCategories
      });

      // Validate the complete FormData
      const validation = validateProjectFormData(formData);
      expect(validation.isValid).toBe(true);

      // Extract and verify data
      const extractedProject = extractProjectFromFormData(formData);
      const extractedFiles = extractFilesFromFormData(formData);
      const extractedCategories = extractCategoriesFromFormData(formData);

      expect(extractedProject.name).toBe(mockProject.name);
      expect(extractedFiles).toHaveLength(2);
      expect(extractedCategories).toEqual([
        "DossierAppelOffres",
        "CahierClausesTechniquesParticulieres"
      ]);
    });
  });
});