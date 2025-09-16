import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PasswordApiService } from '../../lib/password-api-service';
import type { ChangePasswordRequest, ForgotPasswordRequest, ResetPasswordRequest, ResetPasswordWithTokenRequest } from '../../models/password';

// Mock the API config
vi.mock('../../lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api'
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('PasswordApiService', () => {
  let service: PasswordApiService;
  const mockToken = 'test-token-123';

  beforeEach(() => {
    service = new PasswordApiService();
    mockFetch.mockClear();
  });

  describe('getPasswordStatus', () => {
    it('should fetch password status with correct headers', async () => {
      const mockResponse = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 30,
        isExpired: false,
        needsChange: false,
        warning: false
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.getPasswordStatus(mockToken);

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/auth/password-status',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${mockToken}`
          },
          cache: 'no-store'
        }
      );
      expect(result).toEqual(mockResponse);
    });

    it('should handle API errors correctly', async () => {
      const errorResponse = {
        message: 'Unauthorized',
        title: 'Authentication Error'
      };

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve(errorResponse)
      });

      await expect(service.getPasswordStatus(mockToken)).rejects.toThrow('Unauthorized');
    });
  });

  describe('changePassword', () => {
    it('should send change password request with correct data', async () => {
      const requestData: ChangePasswordRequest = {
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword456'
      };

      const mockResponse = {
        message: 'Password changed successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.changePassword(requestData, mockToken);

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/auth/change-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${mockToken}`
          },
          body: JSON.stringify(requestData)
        }
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('resetUserPassword', () => {
    it('should send admin reset request with correct data', async () => {
      const requestData: ResetPasswordRequest = {
        userId: 'user-123',
        newPassword: 'newPassword789'
      };

      const mockResponse = {
        message: 'User password reset successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.resetUserPassword(requestData, mockToken);

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/auth/reset-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${mockToken}`
          },
          body: JSON.stringify(requestData)
        }
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('forgotPassword', () => {
    it('should send forgot password request without auth token', async () => {
      const requestData: ForgotPasswordRequest = {
        email: 'user@example.com'
      };

      const mockResponse = {
        message: 'Password reset email sent'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.forgotPassword(requestData);

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/auth/forgot-password',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestData)
        }
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('resetPasswordWithToken', () => {
    it('should send token-based reset request without auth token', async () => {
      const requestData: ResetPasswordWithTokenRequest = {
        token: 'reset-token-123',
        newPassword: 'newPassword999'
      };

      const mockResponse = {
        message: 'Password reset successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.resetPasswordWithToken(requestData);

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/auth/reset-password-with-token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestData)
        }
      );
      expect(result).toEqual(mockResponse);
    });
  });

  describe('error handling', () => {
    it('should handle network errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      await expect(service.getPasswordStatus(mockToken)).rejects.toThrow('Network error');
    });

    it('should handle empty response bodies', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve('')
      });

      const result = await service.getPasswordStatus(mockToken);
      expect(result).toEqual({});
    });

    it('should handle malformed error responses', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('Invalid JSON'))
      });

      await expect(service.getPasswordStatus(mockToken)).rejects.toThrow('Internal Server Error');
    });

    it('should handle 401 Unauthorized errors with proper error details', async () => {
      const errorResponse = {
        message: 'Password has expired',
        title: 'Authentication Error'
      };

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: () => Promise.resolve(errorResponse)
      });

      await expect(service.getPasswordStatus(mockToken)).rejects.toThrow('Password has expired');
    });

    it('should handle validation errors with error details', async () => {
      const errorResponse = {
        message: 'Validation failed',
        errors: {
          newPassword: ['Password must be at least 8 characters long']
        }
      };

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () => Promise.resolve(errorResponse)
      });

      await expect(service.changePassword({ currentPassword: 'old', newPassword: 'short' }, mockToken))
        .rejects.toThrow('Validation failed');
    });
  });

  describe('edge cases', () => {
    it('should handle null token gracefully', async () => {
      const mockResponse = {
        passwordLastChanged: null,
        daysUntilExpiration: 0,
        isExpired: true,
        needsChange: true,
        warning: false
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.getPasswordStatus('');
      expect(result).toEqual(mockResponse);
    });

    it('should handle complex password requirements', async () => {
      const requestData: ChangePasswordRequest = {
        currentPassword: 'oldPassword123',
        newPassword: 'NewPassword123!@#' // Complex password
      };

      const mockResponse = {
        message: 'Password changed successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.changePassword(requestData, mockToken);
      expect(result).toEqual(mockResponse);
    });

    it('should handle very long token for reset password with token', async () => {
      const longToken = 'a'.repeat(500); // Very long token
      const requestData: ResetPasswordWithTokenRequest = {
        token: longToken,
        newPassword: 'newPassword456'
      };

      const mockResponse = {
        message: 'Password reset successfully'
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(JSON.stringify(mockResponse))
      });

      const result = await service.resetPasswordWithToken(requestData);
      expect(result).toEqual(mockResponse);
    });
  });
});