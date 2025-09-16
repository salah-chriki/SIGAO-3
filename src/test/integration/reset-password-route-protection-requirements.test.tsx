import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { useRouter, useSearchParams } from 'next/navigation';
import ResetPasswordPage from '@/app/reset-password/page';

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

describe('Reset Password Route Protection - Requirements Verification', () => {
  const mockReplace = vi.fn();
  const mockRouter = {
    replace: mockReplace,
    push: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (useRouter as any).mockReturnValue(mockRouter);
  });

  describe('Requirement 1.2: Forgot password flow continues to work', () => {
    it('allows access to reset password page when token is provided (email flow)', async () => {
      // Mock useSearchParams to return a valid token (simulating email link)
      const emailToken = 'valid-email-reset-token-123';
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(emailToken),
      });

      render(<ResetPasswordPage />);

      // Should NOT redirect to login since we have a token
      expect(mockReplace).not.toHaveBeenCalled();

      // Should render the reset password form
      await waitFor(() => {
        expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
      });

      // Should show form fields for password reset
      expect(screen.getByLabelText('Nouveau mot de passe')).toBeInTheDocument();
      expect(screen.getByLabelText('Confirmer le mot de passe')).toBeInTheDocument();

      // Should NOT show current password field (that's for change mode)
      expect(screen.queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument();
    });
  });

  describe('Requirement 1.4: Reset password page redirects to login when no token', () => {
    it('redirects to login when no token is provided', async () => {
      // Mock useSearchParams to return null for token
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(null),
      });

      render(<ResetPasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });

    it('redirects to login when token is empty', async () => {
      // Mock useSearchParams to return empty string for token
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(''),
      });

      render(<ResetPasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });

    it('redirects to login when token is undefined', async () => {
      // Mock useSearchParams to return undefined for token
      (useSearchParams as any).mockReturnValue({
        get: vi.fn().mockReturnValue(undefined),
      });

      render(<ResetPasswordPage />);

      // Should redirect to login
      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/login');
      });
    });
  });

  describe('Requirement 3.4: Preserve existing behavior', () => {
    it('maintains existing redirect behavior for invalid access attempts', async () => {
      // Test various invalid token scenarios
      const invalidTokenScenarios = [null, '', undefined, false, 0];

      for (const invalidToken of invalidTokenScenarios) {
        vi.clearAllMocks();
        
        (useSearchParams as any).mockReturnValue({
          get: vi.fn().mockReturnValue(invalidToken),
        });

        const { unmount } = render(<ResetPasswordPage />);

        // Should always redirect to login for invalid tokens
        await waitFor(() => {
          expect(mockReplace).toHaveBeenCalledWith('/login');
        });

        unmount();
      }
    });

    it('preserves existing behavior for valid token access', async () => {
      // Test that valid tokens allow access (preserving forgot password flow)
      const validTokens = [
        'valid-token-123',
        'email-reset-token-abc',
        'forgot-password-token-xyz'
      ];

      for (const validToken of validTokens) {
        vi.clearAllMocks();
        
        (useSearchParams as any).mockReturnValue({
          get: vi.fn().mockReturnValue(validToken),
        });

        const { unmount } = render(<ResetPasswordPage />);

        // Should NOT redirect to login for valid tokens
        expect(mockReplace).not.toHaveBeenCalled();

        // Should render the form
        await waitFor(() => {
          expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
        });

        unmount();
      }
    });
  });
});