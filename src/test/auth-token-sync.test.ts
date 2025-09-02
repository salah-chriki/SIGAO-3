import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getAuthToken } from '@/lib/auth-utils';

// Mock document.cookie
Object.defineProperty(document, 'cookie', {
  writable: true,
  value: '',
});

describe('Auth Token Synchronization Tests', () => {
  beforeEach(() => {
    // Clear all storage
    localStorage.clear();
    document.cookie = '';
    
    // Mock window
    Object.defineProperty(window, 'location', {
      value: { protocol: 'https:' },
      writable: true
    });
  });

  afterEach(() => {
    localStorage.clear();
    document.cookie = '';
  });

  it('should retrieve token from localStorage first', () => {
    const testToken = 'test-token-123';
    localStorage.setItem('token', testToken);
    
    const token = getAuthToken();
    expect(token).toBe(testToken);
  });

  it('should retrieve token from auth-storage if direct token not found', () => {
    const testToken = 'auth-storage-token-456';
    const authStorage = {
      state: { token: testToken }
    };
    localStorage.setItem('auth-storage', JSON.stringify(authStorage));
    
    const token = getAuthToken();
    expect(token).toBe(testToken);
  });

  it('should retrieve token from cookies as fallback', () => {
    const testToken = 'cookie-token-789';
    document.cookie = `token=${testToken}; path=/`;
    
    const token = getAuthToken();
    expect(token).toBe(testToken);
    
    // Should also sync to localStorage
    expect(localStorage.getItem('token')).toBe(testToken);
  });

  it('should return undefined if no token found anywhere', () => {
    const token = getAuthToken();
    expect(token).toBeUndefined();
  });

  it('should prioritize localStorage over cookies', () => {
    const localToken = 'local-token';
    const cookieToken = 'cookie-token';
    
    localStorage.setItem('token', localToken);
    document.cookie = `token=${cookieToken}; path=/`;
    
    const token = getAuthToken();
    expect(token).toBe(localToken);
  });

  it('should handle malformed auth-storage gracefully', () => {
    localStorage.setItem('auth-storage', 'invalid-json');
    document.cookie = 'token=fallback-token; path=/';
    
    const token = getAuthToken();
    expect(token).toBe('fallback-token');
  });
});