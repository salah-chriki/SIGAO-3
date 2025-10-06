/**
 * Simple test file for the refactored error handling system
 */

import { describe, it, expect } from 'vitest';
import { categorizeError } from '@/lib/error-handling';
import { ERROR_DICTIONARY } from '@/lib/error-dictionary';

describe('Error Handling System', () => {
  it('should categorize network errors correctly', () => {
    const networkError = new Error('Failed to fetch');
    const result = categorizeError(networkError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.NETWORK.CONNECTION_FAILED.code);
    expect(result.retryable).toBe(true);
  });

  it('should categorize authentication errors correctly', () => {
    const authError = new Error('401 Unauthorized');
    const result = categorizeError(authError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.AUTH.SESSION_EXPIRED.code);
    expect(result.retryable).toBe(false);
  });

  it('should categorize permission errors correctly', () => {
    const permissionError = new Error('403 Forbidden');
    const result = categorizeError(permissionError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.PERMISSION.INSUFFICIENT_PRIVILEGES.code);
    expect(result.retryable).toBe(false);
  });

  it('should categorize current password incorrect errors correctly', () => {
    const passwordError = new Error('Current password is incorrect');
    const result = categorizeError(passwordError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.VALIDATION.CURRENT_PASSWORD_INCORRECT.code);
    expect(result.retryable).toBe(false);
  });

  it('should categorize new password same as current errors correctly', () => {
    const passwordError = new Error('New password must be different from current password');
    const result = categorizeError(passwordError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.VALIDATION.NEW_PASSWORD_SAME_AS_CURRENT.code);
    expect(result.retryable).toBe(false);
  });

  it('should handle unknown errors with fallback', () => {
    const unknownError = new Error('Unknown error occurred');
    const result = categorizeError(unknownError);
    
    expect(result.code).toBe(ERROR_DICTIONARY.GENERIC.code);
    expect(result.retryable).toBe(false);
  });
});