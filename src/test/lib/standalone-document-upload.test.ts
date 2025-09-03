import { describe, it, expect, vi, beforeEach } from 'vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uploadDocumentToDao, uploadMultipleDocumentsToDao, shouldUseStandaloneUpload } from '@/lib/standalone-document-upload';
import type { DocumentCategory } from '@/lib/types';

// Mock dependencies
vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ Authorization: 'Bearer test-token' })),
  getApiBaseUrl: vi.fn(() => 'http://localhost:5000/api'),
}));

vi.mock('@/lib/document-category-mapping', () => ({
  mapCategoryToBackend: vi.fn((category) => `Backend${category}`),
}));

// Mock fetch
global.fetch = vi.fn();

describe('Standalone Document Upload Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('uploadDocumentToDao', () => {
    it('should upload document successfully', async () => {
      const mockResponse = {
        success: true,
        document: {
          id: 'doc-123',
          name: 'test-document.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc.pdf'
        },
        message: 'Document uploaded successfully'
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123',
        description: 'Test description'
      };

      const result = await uploadDocumentToDao(request);

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/documents/upload',
        expect.objectContaining({
          method: 'POST',
          credentials: 'include',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token'
          }),
          body: expect.any(FormData)
        })
      );

      // Verify FormData structure
      const callArgs = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      const formData = callArgs[1].body as FormData;
      
      expect(formData.get('File')).toEqual(request.file);
      expect(formData.get('Name')).toBe('test-document.pdf');
      expect(formData.get('Category')).toBe('BackendAutre'); // Mapped by mock
      expect(formData.get('DaoId')).toBe('dao-123');
      expect(formData.get('Description')).toBe('Test description');
    });

    it('should handle upload without description', async () => {
      const mockResponse = {
        success: true,
        document: {
          id: 'doc-123',
          name: 'test-document.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc.pdf'
        },
        message: 'Document uploaded successfully'
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
        // No description
      };

      await uploadDocumentToDao(request);

      const callArgs = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      const formData = callArgs[1].body as FormData;
      
      expect(formData.has('Description')).toBe(false);
    });

    it('should handle INVALID_USER_TOKEN error', async () => {
      const mockErrorResponse = {
        error: {
          code: 'INVALID_USER_TOKEN',
          message: 'Invalid user token'
        }
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        status: 401,
        json: () => Promise.resolve(mockErrorResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('Votre session a expiré. Veuillez vous reconnecter.');
    });

    it('should handle VALIDATION_ERROR', async () => {
      const mockErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'File is required and cannot be empty'
        }
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        status: 400,
        json: () => Promise.resolve(mockErrorResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('File is required and cannot be empty');
    });

    it('should handle OPERATION_ERROR', async () => {
      const mockErrorResponse = {
        error: {
          code: 'OPERATION_ERROR',
          message: 'Database operation failed'
        }
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        status: 500,
        json: () => Promise.resolve(mockErrorResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('Erreur lors de l\'opération. Veuillez réessayer.');
    });

    it('should handle SERVER_ERROR', async () => {
      const mockErrorResponse = {
        error: {
          code: 'SERVER_ERROR',
          message: 'Internal server error occurred'
        }
      };

      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        status: 500,
        json: () => Promise.resolve(mockErrorResponse),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('Erreur interne du serveur. Veuillez réessayer plus tard.');
    });

    it('should handle network errors', async () => {
      (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('Network error'));

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('Network error');
    });

    it('should handle malformed error responses', async () => {
      (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('Invalid JSON')),
      });

      const request = {
        file: new File(['test content'], 'test-document.pdf', { type: 'application/pdf' }),
        name: 'test-document.pdf',
        category: 'Autre' as DocumentCategory,
        daoId: 'dao-123'
      };

      await expect(uploadDocumentToDao(request)).rejects.toThrow('HTTP 500: Internal Server Error');
    });
  });

  describe('uploadMultipleDocumentsToDao', () => {
    it('should upload multiple documents successfully', async () => {
      const mockResponse1 = {
        success: true,
        document: {
          id: 'doc-1',
          name: 'doc1.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc1.pdf'
        },
        message: 'Document uploaded successfully'
      };

      const mockResponse2 = {
        success: true,
        document: {
          id: 'doc-2',
          name: 'doc2.docx',
          category: 'Plans Techniques',
          size: 2048,
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          url: 'http://example.com/doc2.docx'
        },
        message: 'Document uploaded successfully'
      };

      (global.fetch as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockResponse1),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockResponse2),
        });

      const requests = [
        {
          file: new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
          name: 'doc1.pdf',
          category: 'Autre' as DocumentCategory,
          daoId: 'dao-123'
        },
        {
          file: new File(['content2'], 'doc2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
          name: 'doc2.docx',
          category: 'Plans Techniques' as DocumentCategory,
          daoId: 'dao-123'
        }
      ];

      const progressCallback = vi.fn();
      const result = await uploadMultipleDocumentsToDao(requests, progressCallback);

      expect(result.successful).toHaveLength(2);
      expect(result.failed).toHaveLength(0);
      expect(result.successful[0]).toEqual(mockResponse1);
      expect(result.successful[1]).toEqual(mockResponse2);

      // Verify progress callback was called
      expect(progressCallback).toHaveBeenCalledWith(0, 2, 'doc1.pdf');
      expect(progressCallback).toHaveBeenCalledWith(1, 2, 'doc2.docx');
      expect(progressCallback).toHaveBeenCalledWith(2, 2, '');
    });

    it('should handle partial failures', async () => {
      const mockSuccessResponse = {
        success: true,
        document: {
          id: 'doc-1',
          name: 'doc1.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc1.pdf'
        },
        message: 'Document uploaded successfully'
      };

      const mockErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid file type'
        }
      };

      (global.fetch as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSuccessResponse),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          json: () => Promise.resolve(mockErrorResponse),
        });

      const requests = [
        {
          file: new File(['content1'], 'doc1.pdf', { type: 'application/pdf' }),
          name: 'doc1.pdf',
          category: 'Autre' as DocumentCategory,
          daoId: 'dao-123'
        },
        {
          file: new File(['content2'], 'doc2.txt', { type: 'text/plain' }),
          name: 'doc2.txt',
          category: 'Autre' as DocumentCategory,
          daoId: 'dao-123'
        }
      ];

      const result = await uploadMultipleDocumentsToDao(requests);

      expect(result.successful).toHaveLength(1);
      expect(result.failed).toHaveLength(1);
      expect(result.successful[0]).toEqual(mockSuccessResponse);
      expect(result.failed[0].request).toEqual(requests[1]);
      expect(result.failed[0].error.message).toBe('Invalid file type');
    });

    it('should continue uploading after failures', async () => {
      // First upload fails, second succeeds
      const mockErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'File too large'
        }
      };

      const mockSuccessResponse = {
        success: true,
        document: {
          id: 'doc-2',
          name: 'doc2.pdf',
          category: 'Autre',
          size: 1024,
          type: 'application/pdf',
          url: 'http://example.com/doc2.pdf'
        },
        message: 'Document uploaded successfully'
      };

      (global.fetch as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          json: () => Promise.resolve(mockErrorResponse),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockSuccessResponse),
        });

      const requests = [
        {
          file: new File(['large content'], 'large.pdf', { type: 'application/pdf' }),
          name: 'large.pdf',
          category: 'Autre' as DocumentCategory,
          daoId: 'dao-123'
        },
        {
          file: new File(['small content'], 'small.pdf', { type: 'application/pdf' }),
          name: 'small.pdf',
          category: 'Autre' as DocumentCategory,
          daoId: 'dao-123'
        }
      ];

      const result = await uploadMultipleDocumentsToDao(requests);

      expect(result.successful).toHaveLength(1);
      expect(result.failed).toHaveLength(1);
      expect(result.successful[0]).toEqual(mockSuccessResponse);

      // Verify both API calls were made
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('shouldUseStandaloneUpload', () => {
    it('should return true when daoId is provided', () => {
      expect(shouldUseStandaloneUpload('dao-123')).toBe(true);
    });

    it('should return false when daoId is empty string', () => {
      expect(shouldUseStandaloneUpload('')).toBe(false);
    });

    it('should return false when daoId is undefined', () => {
      expect(shouldUseStandaloneUpload(undefined)).toBe(false);
    });

    it('should return false when daoId is null', () => {
      expect(shouldUseStandaloneUpload(null)).toBe(false);
    });

    it('should return false when daoId is whitespace only', () => {
      expect(shouldUseStandaloneUpload('   ')).toBe(false);
    });
  });
});