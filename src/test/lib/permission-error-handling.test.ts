/**
 * Tests for permission error handling system
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  mapToOwnershipError,
  formatBulkPermissionErrors,
  isPermissionError,
  extractDocumentInfoFromError,
  type OwnershipError
} from '@/lib/error-handling';
import {
  permissionErrorHandler,
  interceptPermissionErrors,
  isOwnershipError,
  getOwnershipError
} from '@/lib/api-middleware/permission-interceptor';

describe('Permission Error Handling', () => {
  beforeEach(() => {
    // Clear any existing listeners
    permissionErrorHandler.clearListeners();
  });

  afterEach(() => {
    permissionErrorHandler.clearListeners();
  });

  describe('mapToOwnershipError', () => {
    it('should map DOCUMENT_OWNERSHIP_REQUIRED error correctly', () => {
      const errorResponse = {
        status: 403,
        code: 'DOCUMENT_OWNERSHIP_REQUIRED',
        message: 'Document ownership required'
      };

      const result = mapToOwnershipError(errorResponse, 'doc-123', 'test-document.pdf');

      expect(result).toEqual({
        type: 'ownership',
        code: 'DOCUMENT_OWNERSHIP_REQUIRED',
        message: 'Document ownership required',
        documentId: 'doc-123',
        documentName: 'test-document.pdf',
        userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés. Le document "test-document.pdf" appartient à un autre utilisateur.'
      });
    });

    it('should map ADMIN_PRIVILEGES_REQUIRED error correctly', () => {
      const errorResponse = {
        status: 403,
        code: 'ADMIN_PRIVILEGES_REQUIRED',
        message: 'Admin privileges required'
      };

      const result = mapToOwnershipError(errorResponse);

      expect(result).toEqual({
        type: 'admin_required',
        code: 'ADMIN_PRIVILEGES_REQUIRED',
        message: 'Admin privileges required',
        documentId: undefined,
        documentName: undefined,
        userMessage: 'Cette action nécessite des privilèges d\'administrateur.'
      });
    });

    it('should map authentication errors correctly', () => {
      const errorResponse = {
        status: 401,
        code: 'TOKEN_EXPIRED',
        message: 'Token expired'
      };

      const result = mapToOwnershipError(errorResponse);

      expect(result).toEqual({
        type: 'authentication',
        code: 'TOKEN_EXPIRED',
        message: 'Token expired',
        documentId: undefined,
        documentName: undefined,
        userMessage: 'Votre session a expiré. Veuillez vous reconnecter pour continuer.'
      });
    });

    it('should handle generic 403 errors without specific code', () => {
      const errorResponse = {
        status: 403,
        message: 'Forbidden'
      };

      const result = mapToOwnershipError(errorResponse);

      expect(result.type).toBe('ownership');
      expect(result.code).toBe('DOCUMENT_OWNERSHIP_REQUIRED');
      expect(result.userMessage).toBe('Vous ne pouvez modifier que les documents que vous avez téléchargés.');
    });

    it('should handle unknown errors', () => {
      const errorResponse = {
        status: 500,
        code: 'UNKNOWN_ERROR',
        message: 'Unknown error'
      };

      const result = mapToOwnershipError(errorResponse);

      expect(result.type).toBe('general');
      expect(result.code).toBe('UNKNOWN_ERROR');
    });
  });

  describe('formatBulkPermissionErrors', () => {
    it('should format successful bulk operation', () => {
      const result = formatBulkPermissionErrors(3, 3, []);
      expect(result).toBe('3 document(s) traité(s) avec succès.');
    });

    it('should format single failure', () => {
      const failedDocs = [{
        documentId: 'doc-1',
        documentName: 'test.pdf',
        error: {
          type: 'ownership' as const,
          code: 'DOCUMENT_OWNERSHIP_REQUIRED',
          message: 'Ownership required',
          userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.'
        }
      }];

      const result = formatBulkPermissionErrors(1, 0, failedDocs);
      expect(result).toBe('Vous ne pouvez modifier que les documents que vous avez téléchargés.');
    });

    it('should format mixed results', () => {
      const failedDocs = [
        {
          documentId: 'doc-1',
          documentName: 'test1.pdf',
          error: {
            type: 'ownership' as const,
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Ownership required',
            userMessage: 'Ownership error'
          }
        },
        {
          documentId: 'doc-2',
          documentName: 'test2.pdf',
          error: {
            type: 'admin_required' as const,
            code: 'ADMIN_PRIVILEGES_REQUIRED',
            message: 'Admin required',
            userMessage: 'Admin error'
          }
        }
      ];

      const result = formatBulkPermissionErrors(4, 2, failedDocs);
      expect(result).toContain('2 sur 4 document(s) traité(s)');
      expect(result).toContain('1 document(s) nécessitent des permissions de propriétaire');
      expect(result).toContain('1 document(s) nécessitent des privilèges d\'administrateur');
    });
  });

  describe('isPermissionError', () => {
    it('should identify 403 status errors', () => {
      const error = { status: 403 };
      expect(isPermissionError(error)).toBe(true);
    });

    it('should identify response 403 errors', () => {
      const error = { response: { status: 403 } };
      expect(isPermissionError(error)).toBe(true);
    });

    it('should identify permission error codes', () => {
      const error = { code: 'DOCUMENT_OWNERSHIP_REQUIRED' };
      expect(isPermissionError(error)).toBe(true);
    });

    it('should not identify non-permission errors', () => {
      const error = { status: 500 };
      expect(isPermissionError(error)).toBe(false);
    });
  });

  describe('extractDocumentInfoFromError', () => {
    it('should extract document info from error object', () => {
      const error = {
        documentId: 'doc-123',
        documentName: 'test.pdf'
      };

      const result = extractDocumentInfoFromError(error);
      expect(result).toEqual({
        documentId: 'doc-123',
        documentName: 'test.pdf'
      });
    });

    it('should extract document info from response data', () => {
      const error = {
        response: {
          data: {
            documentId: 'doc-456',
            documentName: 'another.pdf'
          }
        }
      };

      const result = extractDocumentInfoFromError(error);
      expect(result).toEqual({
        documentId: 'doc-456',
        documentName: 'another.pdf'
      });
    });

    it('should handle missing document info', () => {
      const error = { message: 'Some error' };
      const result = extractDocumentInfoFromError(error);
      expect(result).toEqual({
        documentId: undefined,
        documentName: undefined
      });
    });
  });

  describe('Permission Error Handler', () => {
    it('should notify listeners of permission errors', () => {
      const mockListener = vi.fn();
      const unsubscribe = permissionErrorHandler.addListener(mockListener);

      const error = {
        response: {
          status: 403,
          data: {
            code: 'DOCUMENT_OWNERSHIP_REQUIRED',
            message: 'Ownership required'
          }
        }
      };

      permissionErrorHandler.handleError(error, 'doc-123', 'test.pdf');

      expect(mockListener).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'ownership',
          code: 'DOCUMENT_OWNERSHIP_REQUIRED',
          documentId: 'doc-123',
          documentName: 'test.pdf'
        })
      );

      unsubscribe();
    });

    it('should allow unsubscribing from listeners', () => {
      const mockListener = vi.fn();
      const unsubscribe = permissionErrorHandler.addListener(mockListener);

      unsubscribe();

      const error = { response: { status: 403 } };
      permissionErrorHandler.handleError(error);

      expect(mockListener).not.toHaveBeenCalled();
    });
  });

  describe('interceptPermissionErrors', () => {
    it('should pass through successful promises', async () => {
      const successfulPromise = Promise.resolve('success');
      const result = await interceptPermissionErrors(successfulPromise);
      expect(result).toBe('success');
    });

    it('should intercept and enhance 403 errors', async () => {
      const error = {
        response: { status: 403, data: { code: 'DOCUMENT_OWNERSHIP_REQUIRED' } },
        status: 403
      };
      const failingPromise = Promise.reject(error);

      await expect(
        interceptPermissionErrors(failingPromise, { documentId: 'doc-123' })
      ).rejects.toThrow();
    });

    it('should pass through non-403 errors unchanged', async () => {
      const error = new Error('Network error');
      const failingPromise = Promise.reject(error);

      await expect(interceptPermissionErrors(failingPromise)).rejects.toThrow('Network error');
    });
  });

  describe('isOwnershipError and getOwnershipError', () => {
    it('should identify ownership errors', () => {
      const ownershipError: OwnershipError = {
        type: 'ownership',
        code: 'DOCUMENT_OWNERSHIP_REQUIRED',
        message: 'Ownership required',
        userMessage: 'User message'
      };

      const error = new Error('Test error');
      (error as any).ownershipError = ownershipError;

      expect(isOwnershipError(error)).toBe(true);
      expect(getOwnershipError(error)).toEqual(ownershipError);
    });

    it('should handle non-ownership errors', () => {
      const error = new Error('Regular error');

      expect(isOwnershipError(error)).toBe(false);
      expect(getOwnershipError(error)).toBeNull();
    });
  });
});