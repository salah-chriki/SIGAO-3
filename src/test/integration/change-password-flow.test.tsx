import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useRouter, useSearchParams } from 'next/navigation';
import ChangePasswordPage from '@/app/change-password/page';
import ForgotPasswordPage from '@/app/forgot-password/page';
import ResetPasswordPage from '@/app/reset-password/page';
import { useAuthStore } from '@/stores/auth-store';

// Mock Next.js navigation hooks
vi.mock('next/navigation', () => ({
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

// Mock the API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api',
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: vi.fn(),
}));

// Mock fetch
global.fetch = vi.fn();

describe('Change Password Flow Integration Tests', () => {
  const mockReplace = vi.fn();
  const mockPush = vi.fn();
  const mockRouter = {
    replace: mockReplace,
    push: mockPush,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (useRouter as any).mockReturnValue(mockRouter);
    (fetch as any).mockClear();
  });

  describe('Complete expired password change flow', () => {
    it('redirects authenticated user with expired password through complete flow', async () => {
      // Mock authenticated user with expired password
      const mockUser = {
        id: '1',
        email: 'user@example.com',
        name: 'Test User',
        role: 'User',
      };
      const mockToken = 'valid-auth-token';

      (useAuthStore as any).mockReturnValue({
        user: mockUser,
        token: mockToken,
        isAuthenticated: true,
      });

      // Mock successful change password API call
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Password changed successfully' }),
      });

      render(<ChangePasswordPage />);

      // Should render change password form
      await waitFor(() => {
        expect(screen.getByText('Changer le mot de passe')).toBeInTheDocument();
      });

      // Should show expired password message
      expect(screen.getByText('Votre mot de passe a expiré. Veuillez le mettre à jour pour continuer.')).toBeInTheDocument();

      // Should show current password field (change mode)
      expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();
      expect(screen.getByLabelText('Nouveau mot de passe')).toBeInTheDocument();
      expect(screen.getByLabelText('Confirmer le mot de passe')).toBeInTheDocument();

      // Fill out the form
      const currentPasswordInput = screen.getByLabelText('Mot de passe actuel');
      const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(currentPasswordInput, { target: { value: 'oldPassword123!' } });
      fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.click(submitButton);

      // Wait for API call
      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith(
          '/api/auth/change-password',
          expect.objectContaining({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${mockToken}`,
            },
            body: JSON.stringify({
              currentPassword: 'oldPassword123!',
              newPassword: 'newPassword123!',
            }),
          })
        );
      });

      // Should show success message
      await waitFor(() => {
        expect(screen.getByText('Mot de passe mis à jour')).toBeInTheDocument();
      });

      // Should show success description for expired password
      expect(screen.getByText('Votre mot de passe expiré a été mis à jour avec succès.')).toBeInTheDocument();
    });

    it('handles API errors gracefully during password change', async () => {
      const mockUser = {
        id: '1',
        email: 'user@example.com',
        name: 'Test User',
        role: 'User',
      };
      const mockToken = 'valid-auth-token';

      (useAuthStore as any).mockReturnValue({
        user: mockUser,
        token: mockToken,
        isAuthenticated: true,
      });

      // Mock API error response
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ message: 'Current password is incorrect' }),
      });

      render(<ChangePasswordPage />);

      await waitFor(() => {
        expect(screen.getByText('Changer le mot de passe')).toBeInTheDocument();
      });

      // Fill out the form with incorrect current password
      const currentPasswordInput = screen.getByLabelText('Mot de passe actuel');
      const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(currentPasswordInput, { target: { value: 'wrongPassword' } });
      fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.click(submitButton);

      // Should show error message
      await waitFor(() => {
        expect(screen.getByText('Current password is incorrect')).toBeInTheDocument();
      });

      // Form should still be visible for retry
      expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();
    });

    it('validates password requirements before submission', async () => {
      const mockUser = {
        id: '1',
        email: 'user@example.com',
        name: 'Test User',
        role: 'User',
      };
      const mockToken = 'valid-auth-token';

      (useAuthStore as any).mockReturnValue({
        user: mockUser,
        token: mockToken,
        isAuthenticated: true,
      });

      render(<ChangePasswordPage />);

      await waitFor(() => {
        expect(screen.getByText('Changer le mot de passe')).toBeInTheDocument();
      });

      // Try to submit with short password
      const currentPasswordInput = screen.getByLabelText('Mot de passe actuel');
      const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(currentPasswordInput, { target: { value: 'oldPassword123!' } });
      fireEvent.change(newPasswordInput, { target: { value: 'short' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'short' } });
      fireEvent.click(submitButton);

      // Should not make API call due to client-side validation
      expect(fetch).not.toHaveBeenCalled();

      // Try with mismatched passwords
      fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'differentPassword123!' } });
      fireEvent.click(submitButton);

      // Should still not make API call
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  describe('Authentication requirements', () => {
    it('redirects unauthenticated users to login', async () => {
      // Mock unauthenticated state
      (useAuthStore as any).mockReturnValue({
        user: null,
        token: null,
        isAuthenticated: false,
      });

      render(<ChangePasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });

      // Should not render the form
      expect(screen.queryByText('Changer le mot de passe')).not.toBeInTheDocument();
    });

    it('redirects users without token to login', async () => {
      // Mock authenticated state but no token
      const mockUser = {
        id: '1',
        email: 'user@example.com',
        name: 'Test User',
        role: 'User',
      };

      (useAuthStore as any).mockReturnValue({
        user: mockUser,
        token: null,
        isAuthenticated: true,
      });

      render(<ChangePasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });

    it('redirects users without user object to login', async () => {
      // Mock state with token but no user
      (useAuthStore as any).mockReturnValue({
        user: null,
        token: 'valid-token',
        isAuthenticated: false,
      });

      render(<ChangePasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });
  });

  describe('Forgot password flow remains unaffected', () => {
    it('ensures forgot password page works independently', async () => {
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(null),
      });

      // Mock successful forgot password API call
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Email sent successfully' }),
      });

      render(<ForgotPasswordPage />);

      // Should render forgot password form
      expect(screen.getByText('Mot de passe oublié')).toBeInTheDocument();
      expect(screen.getByLabelText('Adresse email')).toBeInTheDocument();

      // Submit form
      const emailInput = screen.getByLabelText('Adresse email');
      const submitButton = screen.getByRole('button', { name: /envoyer/i });

      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.click(submitButton);

      // Should call forgot password API
      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith(
          'http://localhost:3000/api/auth/forgot-password',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'test@example.com' }),
          })
        );
      });

      // Should show success message
      await waitFor(() => {
        expect(screen.getByText('Instructions envoyées')).toBeInTheDocument();
      });
    });

    it('ensures reset password page works with email tokens', async () => {
      const resetToken = 'email-reset-token-123';
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(resetToken),
      });

      // Mock successful reset password API call
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Password reset successfully' }),
      });

      render(<ResetPasswordPage />);

      // Should render reset password form (not change password)
      await waitFor(() => {
        expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
      });

      // Should NOT show current password field (reset mode, not change mode)
      expect(screen.queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument();

      // Should show new password fields
      expect(screen.getByLabelText('Nouveau mot de passe')).toBeInTheDocument();
      expect(screen.getByLabelText('Confirmer le mot de passe')).toBeInTheDocument();

      // Fill out and submit form
      const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.click(submitButton);

      // Should call reset password API with token
      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith(
          'http://localhost:3000/api/auth/reset-password-with-token',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: resetToken,
              NewPassword: 'newPassword123!',
            }),
          })
        );
      });
    });

    it('verifies reset password page redirects to login without token', async () => {
      // Mock no token in URL
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(null),
      });

      render(<ResetPasswordPage />);

      // Should redirect to login (preserving existing behavior)
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });
  });

  describe('Flow separation verification', () => {
    it('ensures change password and reset password use different endpoints', async () => {
      // Test change password endpoint
      const mockUser = {
        id: '1',
        email: 'user@example.com',
        name: 'Test User',
        role: 'User',
      };
      const mockToken = 'valid-auth-token';

      (useAuthStore as any).mockReturnValue({
        user: mockUser,
        token: mockToken,
        isAuthenticated: true,
      });

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Password changed successfully' }),
      });

      const { unmount } = render(<ChangePasswordPage />);

      await waitFor(() => {
        expect(screen.getByText('Changer le mot de passe')).toBeInTheDocument();
      });

      // Submit change password form
      const currentPasswordInput = screen.getByLabelText('Mot de passe actuel');
      const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(currentPasswordInput, { target: { value: 'oldPassword123!' } });
      fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.change(confirmPasswordInput, { target: { value: 'newPassword123!' } });
      fireEvent.click(submitButton);

      // Should use change password endpoint with auth token
      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith(
          '/api/auth/change-password',
          expect.objectContaining({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${mockToken}`,
            },
            body: JSON.stringify({
              currentPassword: 'oldPassword123!',
              newPassword: 'newPassword123!',
            }),
          })
        );
      });

      unmount();
      vi.clearAllMocks();

      // Test reset password endpoint
      const resetToken = 'email-reset-token';
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(resetToken),
      });

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: 'Password reset successfully' }),
      });

      render(<ResetPasswordPage />);

      await waitFor(() => {
        expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
      });

      // Submit reset password form
      const resetNewPasswordInput = screen.getByLabelText('Nouveau mot de passe');
      const resetConfirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
      const resetSubmitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

      fireEvent.change(resetNewPasswordInput, { target: { value: 'resetPassword123!' } });
      fireEvent.change(resetConfirmPasswordInput, { target: { value: 'resetPassword123!' } });
      fireEvent.click(resetSubmitButton);

      // Should use reset password endpoint with email token
      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith(
          'http://localhost:3000/api/auth/reset-password-with-token',
          expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              token: resetToken,
              NewPassword: 'resetPassword123!',
            }),
          })
        );
      });
    });
  });
});