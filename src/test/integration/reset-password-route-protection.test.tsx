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

describe('Reset Password Route Protection', () => {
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

  it('redirects to login when no token is provided', async () => {
    // Mock useSearchParams to return null for token
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(null),
    });

    render(<ResetPasswordPage />);

    // Wait for the useEffect to run
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });
  });

  it('redirects to login when token is empty string', async () => {
    // Mock useSearchParams to return empty string for token
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(''),
    });

    render(<ResetPasswordPage />);

    // Wait for the useEffect to run
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });
  });

  it('renders the reset password form when valid token is provided', async () => {
    // Mock useSearchParams to return a valid token
    const mockToken = 'valid-reset-token-123';
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(mockToken),
    });

    render(<ResetPasswordPage />);

    // Should not redirect to login
    expect(mockReplace).not.toHaveBeenCalled();

    // Should render the reset password form
    await waitFor(() => {
      expect(screen.getByText('Réinitialiser le mot de passe')).toBeInTheDocument();
    });
  });

  it('returns null when no token is provided (prevents rendering)', () => {
    // Mock useSearchParams to return null for token
    (useSearchParams as any).mockReturnValue({
      get: vi.fn().mockReturnValue(null),
    });

    const { container } = render(<ResetPasswordPage />);

    // The component should return null and not render anything
    expect(container.firstChild).toBeNull();
  });

  it('handles token parameter correctly from URL', async () => {
    const mockGet = vi.fn();
    (useSearchParams as any).mockReturnValue({
      get: mockGet,
    });

    // Test that it calls searchParams.get with 'token'
    mockGet.mockReturnValue('test-token');

    render(<ResetPasswordPage />);

    expect(mockGet).toHaveBeenCalledWith('token');
  });
});