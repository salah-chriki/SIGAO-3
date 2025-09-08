/**
 * Tests for comprehensive error handling functionality
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  categorizeError, 
  retryWithBackoff, 
  validateFile, 
  validateFiles, 
  formatMultipleErrors,
  DEFAULT_RETRY_CONFIG 
} from '@/lib/error-handling';

describe('Error Handling Utilities', () => {
  describe('categorizeError', () => {
    it('should categorize network errors correctly', () => {
      const networkError = new Error('Failed to fetch');
      const result = categorizeError(networkError);
      
      expect(result.code).toBe('NETWORK_ERROR');
      expect(result.retryable).toBe(true);
      expect(result.userMessage).toContain('connexion réseau');
    });

    it('should categorize timeout errors correctly', () => {
      const timeoutError = new Error('Request timeout');
      const result = categorizeError(timeoutError);
      
      expect(result.code).toBe('TIMEOUT_ERROR');
      expect(result.retryable).toBe(true);
      expect(result.userMessage).toContain('trop de temps');
    });

    it('should categorize authentication errors correctly', () => {
      const authError = new Error('401 Unauthorized');
      const result = categorizeError(authError);
      
      expect(result.code).toBe('AUTH_ERROR');
      expect(result.retryable).toBe(false);
      expect(result.userMessage).toContain('session a expiré');
    });

    it('should categorize file size errors correctly', () => {
      const fileSizeError = new Error('413 File too large');
      const result = categorizeError(fileSizeError);
      
      expect(result.code).toBe('FILE_SIZE_ERROR');
      expect(result.retryable).toBe(false);
      expect(result.userMessage).toContain('trop volumineux');
    });

    it('should categorize server errors correctly', () => {
      const serverError = new Error('500 Internal Server Error');
      const result = categorizeError(serverError);
      
      expect(result.code).toBe('SERVER_ERROR');
      expect(result.retryable).toBe(true);
      expect(result.userMessage).toContain('serveur temporaire');
    });

    it('should handle unknown errors', () => {
      const unknownError = new Error('Some unknown error');
      const result = categorizeError(unknownError);
      
      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.retryable).toBe(false);
      expect(result.userMessage).toBe('Some unknown error');
    });

    it('should handle non-Error objects', () => {
      const result = categorizeError('string error');
      
      expect(result.code).toBe('UNKNOWN_ERROR');
      expect(result.retryable).toBe(false);
      expect(result.userMessage).toBe('Une erreur inattendue est survenue.');
    });
  });

  describe('retryWithBackoff', () => {
    beforeEach(() => {
      vi.clearAllTimers();
      vi.useFakeTimers();
    });

    it('should succeed on first attempt', async () => {
      const mockOperation = vi.fn().mockResolvedValue('success');
      
      const result = await retryWithBackoff(mockOperation);
      
      expect(result).toBe('success');
      expect(mockOperation).toHaveBeenCalledTimes(1);
    });

    it('should retry on retryable errors', async () => {
      const mockOperation = vi.fn()
        .mockRejectedValueOnce(new Error('Failed to fetch'))
        .mockResolvedValue('success');
      
      const promise = retryWithBackoff(mockOperation, {
        ...DEFAULT_RETRY_CONFIG,
        maxAttempts: 2,
        baseDelay: 100
      });
      
      // Fast-forward through the delay
      await vi.advanceTimersByTimeAsync(2000);
      
      const result = await promise;
      
      expect(result).toBe('success');
      expect(mockOperation).toHaveBeenCalledTimes(2);
    }, 10000);

    it('should not retry on non-retryable errors', async () => {
      const mockOperation = vi.fn().mockRejectedValue(new Error('401 Unauthorized'));
      
      await expect(retryWithBackoff(mockOperation)).rejects.toThrow('401 Unauthorized');
      expect(mockOperation).toHaveBeenCalledTimes(1);
    });

    it('should respect max attempts', async () => {
      const mockOperation = vi.fn().mockRejectedValue(new Error('Failed to fetch'));
      
      const promise = retryWithBackoff(mockOperation, {
        ...DEFAULT_RETRY_CONFIG,
        maxAttempts: 3,
        baseDelay: 100
      });
      
      // Fast-forward through all delays
      await vi.advanceTimersByTimeAsync(5000);
      
      await expect(promise).rejects.toThrow('Failed to fetch');
      expect(mockOperation).toHaveBeenCalledTimes(3);
    }, 10000);
  });

  describe('validateFile', () => {
    it('should validate file size', () => {
      const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf'
      });
      
      const result = validateFile(largeFile);
      
      expect(result).not.toBeNull();
      expect(result?.code).toBe('FILE_SIZE_ERROR');
      expect(result?.userMessage).toContain('dépasse la taille maximale');
    });

    it('should validate file type', () => {
      const invalidFile = new File(['content'], 'file.txt', {
        type: 'text/plain'
      });
      
      const result = validateFile(invalidFile);
      
      expect(result).not.toBeNull();
      expect(result?.code).toBe('FILE_TYPE_ERROR');
      expect(result?.userMessage).toContain('type non supporté');
    });

    it('should pass valid files', () => {
      const validFile = new File(['content'], 'document.pdf', {
        type: 'application/pdf'
      });
      
      const result = validateFile(validFile);
      
      expect(result).toBeNull();
    });
  });

  describe('validateFiles', () => {
    it('should detect duplicate files', () => {
      const file1 = new File(['content'], 'document.pdf', { type: 'application/pdf' });
      const file2 = new File(['content'], 'document.pdf', { type: 'application/pdf' });
      
      const result = validateFiles([file1, file2]);
      
      expect(result).toHaveLength(1);
      expect(result[0].code).toBe('DUPLICATE_FILE');
    });

    it('should detect duplicates with existing files', () => {
      const file = new File(['content'], 'existing.pdf', { type: 'application/pdf' });
      
      const result = validateFiles([file], ['existing.pdf']);
      
      expect(result).toHaveLength(1);
      expect(result[0].code).toBe('DUPLICATE_FILE');
    });

    it('should validate multiple files', () => {
      const validFile = new File(['content'], 'valid.pdf', { type: 'application/pdf' });
      const invalidFile = new File(['content'], 'invalid.txt', { type: 'text/plain' });
      const largeFile = new File(['x'.repeat(11 * 1024 * 1024)], 'large.pdf', {
        type: 'application/pdf'
      });
      
      const result = validateFiles([validFile, invalidFile, largeFile]);
      
      expect(result).toHaveLength(2);
      expect(result.some(r => r.code === 'FILE_TYPE_ERROR')).toBe(true);
      expect(result.some(r => r.code === 'FILE_SIZE_ERROR')).toBe(true);
    });
  });

  describe('formatMultipleErrors', () => {
    it('should format single error', () => {
      const errors = [{
        code: 'FILE_SIZE_ERROR',
        message: 'File too large',
        userMessage: 'Le fichier est trop volumineux.',
        retryable: false
      }];
      
      const result = formatMultipleErrors(errors);
      
      expect(result).toBe('Le fichier est trop volumineux.');
    });

    it('should format multiple errors of same type', () => {
      const errors = [
        {
          code: 'FILE_SIZE_ERROR',
          message: 'File1 too large',
          userMessage: 'Le fichier "file1.pdf" est trop volumineux.',
          retryable: false
        },
        {
          code: 'FILE_SIZE_ERROR',
          message: 'File2 too large',
          userMessage: 'Le fichier "file2.pdf" est trop volumineux.',
          retryable: false
        }
      ];
      
      const result = formatMultipleErrors(errors);
      
      expect(result).toContain('2 fichiers dépassent la taille maximale');
    });

    it('should format multiple errors of different types', () => {
      const errors = [
        {
          code: 'FILE_SIZE_ERROR',
          message: 'File too large',
          userMessage: 'Le fichier est trop volumineux.',
          retryable: false
        },
        {
          code: 'FILE_TYPE_ERROR',
          message: 'Invalid type',
          userMessage: 'Type de fichier non supporté.',
          retryable: false
        }
      ];
      
      const result = formatMultipleErrors(errors);
      
      expect(result).toContain('Le fichier est trop volumineux.');
      expect(result).toContain('Type de fichier non supporté.');
    });

    it('should return empty string for no errors', () => {
      const result = formatMultipleErrors([]);
      expect(result).toBe('');
    });
  });
});