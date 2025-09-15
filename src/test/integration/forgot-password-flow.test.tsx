import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ForgotPasswordPage from '@/app/forgot-password/page';
import { ToastProvider } from '@/components/ui/toast';

// Mock the API calls
global.fetch = vi.fn();

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
  useSearchParams: () => ({
    get: vi.fn().mockReturnValue(null),
  }),
}));

describe('Forgot Password Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the forgot password page', () => {
    render(
      <ToastProvider>
        <ForgotPasswordPage />
      </ToastProvider>
    );
    
    expect(screen.getByText('Mot de passe oublié')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse email')).toBeInTheDocument();
    expect(screen.getByText('Envoyer le lien de réinitialisation')).toBeInTheDocument();
  });

  it('submits the form and shows success message', async () => {
    // Mock successful API response
    (global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ message: 'Success' }),
    });

    render(
      <ToastProvider>
        <ForgotPasswordPage />
      </ToastProvider>
    );

    const emailInput = screen.getByLabelText('Adresse email');
    const submitButton = screen.getByText('Envoyer le lien de réinitialisation');

    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText('Vérifiez votre email')).toBeInTheDocument();
    });
  });
});