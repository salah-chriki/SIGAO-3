import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useRouter, useSearchParams } from 'next/navigation';
import ForgotPasswordPage from '@/app/forgot-password/page';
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

// Mock fetch
global.fetch = vi.fn();

describe('Forgot Password to Reset Password Flow Integration', () => {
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

  it('completes the full forgot password flow without interference', async () => {
    // Step 1: Test forgot password page renders correctly
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(null),
    });

    const { unmount } = render(<ForgotPasswordPage />);

    expect(screen.getByText('Mot de passe oublié')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse email')).toBeInTheDocument();

    // Step 2: Mock successful forgot password API call
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Email sent successfully' }),
    });

    // Submit forgot password form
    const emailInput = screen.getByLabelText('Adresse email');
    const submitButton = screen.getByRole('button', { name: /envoyer/i });

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);

    // Wait for success message
    await waitFor(() => {
      expect(screen.getByText('Instructions envoyées')).toBeInTheDocument();
    });

    // Verify API was called correctly
    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/auth/forgot-password',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com' }),
      })
    );

    unmount();

    // Step 3: Test reset password page with token (simulating email link click)
    const resetToken = 'valid-reset-token-from-email';
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(resetToken),
    });

    render(<ResetPasswordPage />);

    // Should not redirect to login since we have a token
    expect(mockReplace).not.toHaveBeenCalledWith('/login');

    // Should render reset password form
    await waitFor(() => {
      expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
    });

    // Should show the form fields
    expect(screen.getByLabelText('Nouveau mot de passe')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirmer le mot de passe')).toBeInTheDocument();

    // Should NOT show current password field (that's for change mode)
    expect(screen.queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument();
  });

  it('ensures reset password page protection does not break forgot password flow', async () => {
    // Test that accessing reset password without token redirects to login
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(null), // No token
    });

    const { unmount } = render(<ResetPasswordPage />);

    // Should redirect to login
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });

    unmount();

    // Test that accessing reset password with token works correctly
    const validToken = 'email-reset-token-123';
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(validToken),
    });

    render(<ResetPasswordPage />);

    // Should NOT redirect to login
    expect(mockReplace).toHaveBeenCalledTimes(1); // Only the previous call

    // Should render the form
    await waitFor(() => {
      expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
    });
  });

  it('verifies reset password form works correctly with email token', async () => {
    const resetToken = 'valid-email-token';
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(resetToken),
    });

    // Mock successful reset password API call
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Password reset successfully' }),
      headers: new Map([['content-type', 'application/json']]),
    });

    render(<ResetPasswordPage />);

    await waitFor(() => {
      expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
    });

    // Fill out the form
    const newPasswordInput = screen.getByLabelText('Nouveau mot de passe');
    const confirmPasswordInput = screen.getByLabelText('Confirmer le mot de passe');
    const submitButton = screen.getByRole('button', { name: /mettre à jour le mot de passe/i });

    fireEvent.change(newPasswordInput, { target: { value: 'newPassword123!' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'newPassword123!' } });
    fireEvent.click(submitButton);

    // Wait for API call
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

    // Should show success message
    await waitFor(() => {
      expect(screen.getByText('Mot de passe mis à jour')).toBeInTheDocument();
    });
  });
});