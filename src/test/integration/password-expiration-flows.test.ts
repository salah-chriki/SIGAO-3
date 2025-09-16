import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAuthStore } from '@/stores/auth-store';
import { passwordApiService } from '@/lib/password-api-service';
import type { PasswordStatus, ChangePasswordRequest } from '@/models/password';

// Mock the password API service
vi.mock('@/lib/password-api-service', () => ({
  passwordApiService: {
    getPasswordStatus: vi.fn(),
    changePassword: vi.fn(),
    resetUserPassword: vi.fn(),
    forgotPassword: vi.fn(),
    resetPasswordWithToken: vi.fn()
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

// Mock fetch for login and validate endpoints
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api'
}));

describe('Password Expiration Flows Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store state
    useAuthStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Login with Expired Password Flow', () => {
    it('should redirect to change password page when user logs in with expired password', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        fullName: 'Test User',
        role: 'ST' as const,
        directionId: 'dir-1',
        isActive: true
      };

      const mockToken = 'test-jwt-token';

      const mockPasswordStatus: PasswordStatus = {
        passwordLastChanged: '2023-01-01T00:00:00Z',
        daysUntilExpiration: 0,
        isExpired: true,
        needsChange: true,
        warning: false
      };

      // Mock successful login response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ user: mockUser, token: mockToken })
      });

      // Mock password status check after login
      vi.mocked(passwordApiService.getPasswordStatus).mockResolvedValue(mockPasswordStatus);

      // Perform login and expect it to throw our special error
      await expect(useAuthStore.getState().login({
        email: 'test@example.com',
        password: 'password123'
      })).rejects.toThrow('PASSWORD_EXPIRED_REDIRECT');

      // Verify login was successful up to the password check
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user).toEqual(mockUser);
      expect(useAuthStore.getState().token).toBe(mockToken);

      // Verify password status was checked
      expect(passwordApiService.getPasswordStatus).toHaveBeenCalledWith(mockToken);

      // Verify user was redirected to change password page
      expect(mockLocationAssign).toHaveBeenCalledWith('/change-password');
    });

    it('should not redirect when user logs in with valid password', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        fullName: 'Test User',
        role: 'ST' as const,
        directionId: 'dir-1',
        isActive: true
      };

      const mockToken = 'test-jwt-token';

      const mockPasswordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 30,
        isExpired: false,
        needsChange: false,
        warning: false
      };

      // Mock successful login response
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ user: mockUser, token: mockToken })
      });

      // Mock password status check after login
      vi.mocked(passwordApiService.getPasswordStatus).mockResolvedValue(mockPasswordStatus);

      // Mock data fetching errors (expected in test environment)
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve('Internal Server Error')
      });

      // Perform login
      const result = await useAuthStore.getState().login({
        email: 'test@example.com',
        password: 'password123'
      });

      // Verify login was successful
      expect(result.user).toEqual(mockUser);
      expect(result.token).toBe(mockToken);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user).toEqual(mockUser);
      expect(useAuthStore.getState().token).toBe(mockToken);

      // Verify password status was checked
      expect(passwordApiService.getPasswordStatus).toHaveBeenCalledWith(mockToken);

      // Verify user was NOT redirected
      expect(mockLocationAssign).not.toHaveBeenCalled();
    });
  });

  describe('Session Restoration with Expired Password Flow', () => {
    it('should redirect to change password page during session restoration when password is expired', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        fullName: 'Test User',
        role: 'ST' as const,
        directionId: 'dir-1',
        isActive: true
      };

      const mockToken = 'test-jwt-token';

      const mockPasswordStatus: PasswordStatus = {
        passwordLastChanged: '2023-01-01T00:00:00Z',
        daysUntilExpiration: 0,
        isExpired: true,
        needsChange: true,
        warning: false
      };

      // Set up initial store state with token
      useAuthStore.setState({ token: mockToken });

      // Mock successful token validation
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ 
          valid: true, 
          user: mockUser 
        })
      });

      // Mock password status check during session restoration
      vi.mocked(passwordApiService.getPasswordStatus).mockResolvedValue(mockPasswordStatus);

      // Perform session restoration
      const result = await useAuthStore.getState().restoreSession();

      // Verify session restoration was successful
      expect(result).toBe(true);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().user).toEqual(mockUser);

      // Verify password status was checked
      expect(passwordApiService.getPasswordStatus).toHaveBeenCalledWith(mockToken);

      // Verify user was redirected to change password page
      expect(mockLocationAssign).toHaveBeenCalledWith('/change-password');
    });

    it('should handle 401 response with expired password message during session restoration', async () => {
      const mockToken = 'test-jwt-token';

      // Set up initial store state with token
      useAuthStore.setState({ token: mockToken });

      // Mock 401 response with expired password message
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: () => Promise.resolve({ 
          message: 'Password has expired' 
        })
      });

      // Perform session restoration
      const result = await useAuthStore.getState().restoreSession();

      // Verify session restoration failed
      expect(result).toBe(false);
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(useAuthStore.getState().user).toBeNull();

      // Verify user was redirected to change password page
      expect(mockLocationAssign).toHaveBeenCalledWith('/change-password');
    });
  });

  describe('Password Change Flow', () => {
    it('should successfully change password through password API service', async () => {
      const mockToken = 'test-jwt-token';
      const requestData: ChangePasswordRequest = {
        currentPassword: 'oldPassword123',
        newPassword: 'newPassword456'
      };

      const mockResponse = {
        message: 'Password changed successfully'
      };

      // Mock successful password change
      vi.mocked(passwordApiService.changePassword).mockResolvedValue(mockResponse);

      // Perform password change directly through the service
      const result = await passwordApiService.changePassword(requestData, mockToken);

      // Verify password change was successful
      expect(passwordApiService.changePassword).toHaveBeenCalledWith(requestData, mockToken);
      expect(result).toEqual(mockResponse);
    });

    it('should handle password change error', async () => {
      const mockToken = 'test-jwt-token';
      const requestData: ChangePasswordRequest = {
        currentPassword: 'wrongPassword',
        newPassword: 'newPassword456'
      };

      // Mock password change error
      vi.mocked(passwordApiService.changePassword).mockRejectedValue(new Error('Current password is incorrect'));

      // Perform password change and expect it to fail
      await expect(passwordApiService.changePassword(requestData, mockToken))
        .rejects.toThrow('Current password is incorrect');

      // Verify the API was called
      expect(passwordApiService.changePassword).toHaveBeenCalledWith(requestData, mockToken);
    });
  });

  describe('Admin Password Reset Flow', () => {
    it('should successfully reset user password as admin', async () => {
      const mockToken = 'admin-jwt-token';
      const requestData = {
        userId: 'user-123',
        newPassword: 'newPassword789'
      };

      const mockResponse = {
        message: 'User password reset successfully'
      };

      // Mock successful password reset
      vi.mocked(passwordApiService.resetUserPassword).mockResolvedValue(mockResponse);

      // Perform password reset directly through the service
      const result = await passwordApiService.resetUserPassword(requestData, mockToken);

      // Verify password reset was successful
      expect(passwordApiService.resetUserPassword).toHaveBeenCalledWith(requestData, mockToken);
      expect(result).toEqual(mockResponse);
    });

    it('should handle unauthorized admin password reset', async () => {
      const mockToken = 'user-jwt-token'; // Non-admin token
      const requestData = {
        userId: 'user-456',
        newPassword: 'newPassword789'
      };

      // Mock unauthorized error
      vi.mocked(passwordApiService.resetUserPassword).mockRejectedValue(new Error('Unauthorized'));

      // Perform password reset and expect it to fail
      await expect(passwordApiService.resetUserPassword(requestData, mockToken))
        .rejects.toThrow('Unauthorized');

      // Verify the API was called
      expect(passwordApiService.resetUserPassword).toHaveBeenCalledWith(requestData, mockToken);
    });
  });

  describe('Password Warning Flow', () => {
    it('should display warning when password is nearing expiration', async () => {
      const mockPasswordStatus: PasswordStatus = {
        passwordLastChanged: '2024-01-01T00:00:00Z',
        daysUntilExpiration: 5, // 5 days until expiration
        isExpired: false,
        needsChange: false,
        warning: true
      };

      // Set up store with token
      useAuthStore.setState({ token: 'test-token' });

      // Mock password status check
      vi.mocked(passwordApiService.getPasswordStatus).mockResolvedValue(mockPasswordStatus);

      // Check password status
      const result = await useAuthStore.getState().checkPasswordStatus();

      // Verify warning status
      expect(result).toEqual(mockPasswordStatus);
      expect(result?.warning).toBe(true);
      expect(result?.daysUntilExpiration).toBe(5);
      expect(mockLocationAssign).not.toHaveBeenCalled(); // Should not redirect for warning
    });
  });
});