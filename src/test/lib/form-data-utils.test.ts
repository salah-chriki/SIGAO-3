/**
 * Unit tests for FormData preparation utilities
 * Tests FormData creation, validation, and data extraction
 * Requirements: 4.1, 4.2
 */

import { describe, it, expect } from 'vitest';
import {
  prepareFormData,
  isValidProjectFormData,
  extractProjectFromFormData,
  extractFilesFromFormData,
  extractCategoriesFromFormData,
  calculateFormDataSize,
  validateProjectFormData
} from '@/lib/form-data-utils';
import { FORM_DATA_FIELDS } from '@/lib/document-upload-types';
import type { Project } from '@/models/project';

describe('FormData Utilities', () => {
  const mockProject: Project = {
    id: 'test-project-id',
    name: 'Test Project',
    initiatorId: 'user-123',
    initiatorName: 'John Doe',
    divisionId: 'div-456',
    directionId: 'dir-789',
    stage: 'ELABORATION',
    dao: {
      title: 'Test DAO Title',
      description: 'Test DAO Description',
      estimatedBudget: 150000,
      documents: []
    },
    history: [],
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-02T00:00:00Z')
  };

  const mockFiles = [
    new File(['PDF content'], 'document1.pdf', { type: 'application/pdf' }),
    new File(['DOCX content'], 'document2.docx', { 
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
    }),
    new File(['XLSX content'], 'spreadsheet.xlsx', { 
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
    })
  ];

  const mockCategories = [
    'DossierAppelOffres',
    'CahierClausesTechniquesParticulieres',
    'PlansTechniques'
  ];

  describe('prepareFormData', () => {
    it('should create FormData with correct field names', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      expect(formData).toBeInstanceOf(FormData);
      expect(formData.has(FORM_DATA_FIELDS.PROJECT_DATA)).toBe(true);
      expect(formData.has(FORM_DATA_FIELDS.DOCUMENTS)).toBe(true);
      expect(formData.has(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES)).toBe(true);
    });

    it('should serialize project data as JSON string', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const projectDataString = formData.get(FORM_DATA_FIELDS.PROJECT_DATA) as string;
      expect(typeof projectDataString).toBe('string');
      
      const parsedProject = JSON.parse(projectDataString);
      expect(parsedProject.id).toBe(mockProject.id);
      expect(parsedProject.name).toBe(mockProject.name);
      expect(parsedProject.dao.title).toBe(mockProject.dao.title);
    });

    it('should append all files to FormData', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const files = formData.getAll(FORM_DATA_FIELDS.DOCUMENTS);
      expect(files).toHaveLength(3);
      
      files.forEach((file, index) => {
        expect(file).toBeInstanceOf(File);
        expect((file as File).name).toBe(mockFiles[index].name);
      });
    });

    it('should serialize categories as JSON string', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const categoriesString = formData.get(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES) as string;
      expect(typeof categoriesString).toBe('string');
      
      const parsedCategories = JSON.parse(categoriesString);
      expect(parsedCategories).toEqual(mockCategories);
    });

    it('should handle empty files array', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: [],
        categories: []
      });

      expect(formData.has(FORM_DATA_FIELDS.PROJECT_DATA)).toBe(true);
      expect(formData.has(FORM_DATA_FIELDS.DOCUMENTS)).toBe(false); // No files appended
      expect(formData.has(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES)).toBe(true);
      
      const categories = JSON.parse(formData.get(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES) as string);
      expect(categories).toEqual([]);
    });

    it('should validate input parameters', () => {
      // Missing project
      expect(() => prepareFormData({
        project: null as any,
        files: mockFiles,
        categories: mockCategories
      })).toThrow('Project data is required');

      // Invalid files parameter
      expect(() => prepareFormData({
        project: mockProject,
        files: 'not-array' as any,
        categories: mockCategories
      })).toThrow('Files must be provided as an array');

      // Invalid categories parameter
      expect(() => prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: 'not-array' as any
      })).toThrow('Categories must be provided as an array');

      // Mismatched array lengths
      expect(() => prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: ['OnlyOne']
      })).toThrow('Number of files must match number of categories');

      // Invalid file objects
      expect(() => prepareFormData({
        project: mockProject,
        files: ['not-a-file'] as any,
        categories: ['Category']
      })).toThrow('All file array elements must be File objects');
    });
  });

  describe('isValidProjectFormData', () => {
    it('should validate complete FormData', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      expect(isValidProjectFormData(formData)).toBe(true);
    });

    it('should reject incomplete FormData', () => {
      const incompleteFormData = new FormData();
      incompleteFormData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      // Missing DOCUMENTS and DOCUMENT_CATEGORIES

      expect(isValidProjectFormData(incompleteFormData)).toBe(false);
    });

    it('should reject FormData missing project data', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(mockCategories));

      expect(isValidProjectFormData(formData)).toBe(false);
    });

    it('should reject FormData missing documents', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(mockCategories));

      expect(isValidProjectFormData(formData)).toBe(false);
    });

    it('should reject FormData missing categories', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);

      expect(isValidProjectFormData(formData)).toBe(false);
    });
  });

  describe('extractProjectFromFormData', () => {
    it('should extract and parse project data correctly', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const extractedProject = extractProjectFromFormData(formData);
      
      expect(extractedProject).not.toBeNull();
      expect(extractedProject.id).toBe(mockProject.id);
      expect(extractedProject.name).toBe(mockProject.name);
      expect(extractedProject.dao.title).toBe(mockProject.dao.title);
      expect(extractedProject.dao.estimatedBudget).toBe(mockProject.dao.estimatedBudget);
    });

    it('should return null for invalid JSON', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, 'invalid-json');

      const result = extractProjectFromFormData(formData);
      expect(result).toBeNull();
    });

    it('should return null for missing project data', () => {
      const formData = new FormData();
      
      const result = extractProjectFromFormData(formData);
      expect(result).toBeNull();
    });

    it('should return null for non-string project data', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, mockFiles[0]); // File instead of string

      const result = extractProjectFromFormData(formData);
      expect(result).toBeNull();
    });
  });

  describe('extractFilesFromFormData', () => {
    it('should extract all files correctly', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const extractedFiles = extractFilesFromFormData(formData);
      
      expect(extractedFiles).toHaveLength(3);
      extractedFiles.forEach((file, index) => {
        expect(file).toBeInstanceOf(File);
        expect(file.name).toBe(mockFiles[index].name);
        expect(file.type).toBe(mockFiles[index].type);
      });
    });

    it('should return empty array when no files present', () => {
      const formData = new FormData();
      
      const result = extractFilesFromFormData(formData);
      expect(result).toEqual([]);
    });

    it('should filter out non-File entries', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, 'not-a-file'); // String instead of File
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[1]);

      const extractedFiles = extractFilesFromFormData(formData);
      
      expect(extractedFiles).toHaveLength(2);
      expect(extractedFiles[0].name).toBe(mockFiles[0].name);
      expect(extractedFiles[1].name).toBe(mockFiles[1].name);
    });
  });

  describe('extractCategoriesFromFormData', () => {
    it('should extract and parse categories correctly', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const extractedCategories = extractCategoriesFromFormData(formData);
      
      expect(extractedCategories).toEqual(mockCategories);
    });

    it('should return empty array for invalid JSON', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, 'invalid-json');

      const result = extractCategoriesFromFormData(formData);
      expect(result).toEqual([]);
    });

    it('should return empty array for missing categories', () => {
      const formData = new FormData();
      
      const result = extractCategoriesFromFormData(formData);
      expect(result).toEqual([]);
    });

    it('should return empty array for non-array categories', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify('not-an-array'));

      const result = extractCategoriesFromFormData(formData);
      expect(result).toEqual([]);
    });

    it('should handle empty categories array', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify([]));

      const result = extractCategoriesFromFormData(formData);
      expect(result).toEqual([]);
    });
  });

  describe('calculateFormDataSize', () => {
    it('should calculate total file size correctly', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const totalSize = calculateFormDataSize(formData);
      const expectedSize = mockFiles.reduce((sum, file) => sum + file.size, 0);
      
      expect(totalSize).toBe(expectedSize);
    });

    it('should return 0 for FormData with no files', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));

      const totalSize = calculateFormDataSize(formData);
      expect(totalSize).toBe(0);
    });

    it('should handle mixed content in FormData', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, 'not-a-file'); // Non-file entry
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[1]);

      const totalSize = calculateFormDataSize(formData);
      const expectedSize = mockFiles[0].size + mockFiles[1].size;
      
      expect(totalSize).toBe(expectedSize);
    });
  });

  describe('validateProjectFormData', () => {
    it('should validate complete and correct FormData', () => {
      const formData = prepareFormData({
        project: mockProject,
        files: mockFiles,
        categories: mockCategories
      });

      const validation = validateProjectFormData(formData);
      
      expect(validation.isValid).toBe(true);
      expect(validation.error).toBeUndefined();
    });

    it('should reject FormData missing required fields', () => {
      const incompleteFormData = new FormData();
      incompleteFormData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));

      const validation = validateProjectFormData(incompleteFormData);
      
      expect(validation.isValid).toBe(false);
      expect(validation.error).toBe('FormData is missing required fields');
    });

    it('should reject FormData with invalid project data', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, 'invalid-json');
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(mockCategories));

      const validation = validateProjectFormData(formData);
      
      expect(validation.isValid).toBe(false);
      expect(validation.error).toBe('Invalid project data in FormData');
    });

    it('should reject FormData with no files', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(mockCategories));

      const validation = validateProjectFormData(formData);
      
      expect(validation.isValid).toBe(false);
      expect(validation.error).toBe('FormData is missing required fields');
    });

    it('should reject FormData with mismatched files and categories', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[1]);
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(['OnlyOne'])); // Mismatch

      const validation = validateProjectFormData(formData);
      
      expect(validation.isValid).toBe(false);
      expect(validation.error).toBe('Number of categories must match number of files');
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle FormData with duplicate field names', () => {
      const formData = new FormData();
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(mockProject));
      formData.append(FORM_DATA_FIELDS.PROJECT_DATA, 'duplicate-data'); // Duplicate
      formData.append(FORM_DATA_FIELDS.DOCUMENTS, mockFiles[0]);
      formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(['Category']));

      // Should use the first value
      const extractedProject = extractProjectFromFormData(formData);
      expect(extractedProject.id).toBe(mockProject.id);
    });

    it('should handle very large file names', () => {
      const longFileName = 'a'.repeat(255) + '.pdf';
      const fileWithLongName = new File(['content'], longFileName, { type: 'application/pdf' });
      
      const formData = prepareFormData({
        project: mockProject,
        files: [fileWithLongName],
        categories: ['Autre']
      });

      const extractedFiles = extractFilesFromFormData(formData);
      expect(extractedFiles[0].name).toBe(longFileName);
    });

    it('should handle special characters in project data', () => {
      const projectWithSpecialChars = {
        ...mockProject,
        name: 'Projet avec caractères spéciaux: éàü & <>"',
        dao: {
          ...mockProject.dao,
          description: 'Description avec émojis 🚀 et symboles €$£'
        }
      };

      const formData = prepareFormData({
        project: projectWithSpecialChars,
        files: mockFiles,
        categories: mockCategories
      });

      const extractedProject = extractProjectFromFormData(formData);
      expect(extractedProject.name).toBe(projectWithSpecialChars.name);
      expect(extractedProject.dao.description).toBe(projectWithSpecialChars.dao.description);
    });

    it('should handle empty file content', () => {
      const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
      
      const formData = prepareFormData({
        project: mockProject,
        files: [emptyFile],
        categories: ['Autre']
      });

      const extractedFiles = extractFilesFromFormData(formData);
      expect(extractedFiles[0].size).toBe(0);
      expect(extractedFiles[0].name).toBe('empty.pdf');
    });
  });
});