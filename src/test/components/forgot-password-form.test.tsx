import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { ToastProvider } from '@/components/ui/toast';
import { useToast } from '@/hooks/use-toast';
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the useToast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe('ForgotPasswordForm', () => {
  const mockOnSubmit = vi.fn();
  
  beforeEach(() => {
    mockOnSubmit.mockClear();
  });

  it('renders the form correctly', () => {
    render(
      <ToastProvider>
        <ForgotPasswordForm 
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
        />
      </ToastProvider>
    );
    
    expect(screen.getByText('Mot de passe oublié')).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse email')).toBeInTheDocument();
    expect(screen.getByText('Envoyer le lien de réinitialisation')).toBeInTheDocument();
    expect(screen.getByText('Retour à la connexion')).toBeInTheDocument();
  });

  it('calls onSubmit when form is submitted', async () => {
    render(
      <ToastProvider>
        <ForgotPasswordForm 
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
        />
      </ToastProvider>
    );
    
    const emailInput = screen.getByLabelText('Adresse email');
    const submitButton = screen.getByText('Envoyer le lien de réinitialisation');
    
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(submitButton);
    
    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith('test@example.com');
    });
  });

  it('shows success message when success is true', () => {
    render(
      <ToastProvider>
        <ForgotPasswordForm 
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={true}
        />
      </ToastProvider>
    );
    
    expect(screen.getByText('Vérifiez votre email')).toBeInTheDocument();
    expect(screen.getByText('Instructions envoyées')).toBeInTheDocument();
    expect(screen.getByText('Retour à la connexion')).toBeInTheDocument();
  });

  it('shows error message when error is provided', () => {
    const errorMessage = 'Email not found';
    
    render(
      <ToastProvider>
        <ForgotPasswordForm 
          onSubmit={mockOnSubmit}
          loading={false}
          error={errorMessage}
          success={false}
        />
      </ToastProvider>
    );
    
    expect(screen.getByText('Erreur')).toBeInTheDocument();
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
  });
});