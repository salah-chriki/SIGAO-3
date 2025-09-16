import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAuthStore } from '@/stores/auth-store';
import { passwordApiService } from '@/lib/password-api-service';
import type { PasswordStatus } from '@/models/password';

// Mock the password API service
vi.mock('@/lib/password-api-service', () => ({
  passwordApiService: {
    getPasswordStatus: vi.fn()
  }
}));

// Mock window.location.assign
const mockLocationAssign = vi.fn();
Object.defineProperty(window, 'location', {
  value: {
    assign: mockLocationAssign
  },
  writable: true
});

describe('Auth Store Password Expiration Handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store state
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('checkPasswordStatus', () => {
    it('should fetch and store password status when token exists', async () => {
      const mockPasswordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 30,
        isExpired: false,
        needsChange: false,
        warning: false
      };

      vi.mocked(passwordApiService.getPasswordStatus).mockResolvedValue(mockPasswordStatus);

      // Set up store with token
      useAuthStore.setState({ token: 'test-token' });

      const result = await useAuthStore.getState().checkPasswordStatus();

      expect(passwordApiService.getPasswordStatus).toHaveBeenCalledWith('test-token');
      expect(result).toEqual(mockPasswordStatus);
      expect(useAuthStore.getState().passwordStatus).toEqual(mockPasswordStatus);
    });

    it('should return null when no token exists', async () => {
      const result = await useAuthStore.getState().checkPasswordStatus();

      expect(passwordApiService.getPasswordStatus).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });

    it('should handle API errors gracefully', async () => {
      vi.mocked(passwordApiService.getPasswordStatus).mockRejectedValue(new Error('API Error'));

      // Set up store with token
      useAuthStore.setState({ token: 'test-token' });

      const result = await useAuthStore.getState().checkPasswordStatus();

      expect(result).toBeNull();
      expect(useAuthStore.getState().passwordStatus).toBeNull();
    });
  });

  describe('handlePasswordExpiration', () => {
    it('should redirect when password needs change', () => {
      const passwordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 0,
        isExpired: false,
        needsChange: true,
        warning: false
      };

      useAuthStore.getState().handlePasswordExpiration(passwordStatus);

      expect(mockLocationAssign).toHaveBeenCalledWith('/change-password');
    });

    it('should redirect when password is expired', () => {
      const passwordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 0,
        isExpired: true,
        needsChange: false,
        warning: false
      };

      useAuthStore.getState().handlePasswordExpiration(passwordStatus);

      expect(mockLocationAssign).toHaveBeenCalledWith('/change-password');
    });

    it('should not redirect when password is valid', () => {
      const passwordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 30,
        isExpired: false,
        needsChange: false,
        warning: false
      };

      useAuthStore.getState().handlePasswordExpiration(passwordStatus);

      expect(mockLocationAssign).not.toHaveBeenCalled();
    });
  });

  describe('reset', () => {
    it('should clear password status when resetting store', () => {
      // Set up store with password status
      useAuthStore.setState({
        passwordStatus: {
          passwordLastChanged: '2024-01-01T00:00:00Z',
          daysUntilExpiration: 30,
          isExpired: false,
          needsChange: false,
          warning: false
        }
      });

      useAuthStore.getState().reset();

      expect(useAuthStore.getState().passwordStatus).toBeNull();
    });
  });
});