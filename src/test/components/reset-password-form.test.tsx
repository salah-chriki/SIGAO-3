/**
 * Tests for reset password form with improved error handling
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { useToast } from '@/hooks/use-toast';

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: vi.fn(),
}));

// Mock router
const mockRouterPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockRouterPush,
  }),
}));

describe('ResetPasswordForm', () => {
  const mockOnSubmit = vi.fn();
  const mockToast = vi.fn();
  const mockToken = 'test-token-123';

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup mocks
    (useToast as any).mockReturnValue({
      toast: mockToast,
    });
  });

  it('displays error when passwords do not match', async () => {
    render(
      <ResetPasswordForm
        onSubmit={mockOnSubmit}
        loading={false}
        error={null}
        success={false}
        token={mockToken}
      />
    );
    
    // Fill in passwords that don't match
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
      target: { value: 'differentpassword' },
    });
    
    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));
    
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        variant: "destructive",
        title: "Erreur",
        description: "Les mots de passe ne correspondent pas",
      });
    });
    
    // Ensure onSubmit was not called
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it('displays error when password is too short', async () => {
    render(
      <ResetPasswordForm
        onSubmit={mockOnSubmit}
        loading={false}
        error={null}
        success={false}
        token={mockToken}
      />
    );
    
    // Fill in a short password
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
      target: { value: '123' },
    });
    
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
      target: { value: '123' },
    });
    
    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));
    
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        variant: "destructive",
        title: "Erreur",
        description: "Le mot de passe doit contenir au moins 8 caractères",
      });
    });
    
    // Ensure onSubmit was not called
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it('displays error when token is invalid', async () => {
    render(
      <ResetPasswordForm
        onSubmit={mockOnSubmit}
        loading={false}
        error={null}
        success={false}
        token="" // Invalid token
      />
    );
    
    // Fill in valid passwords
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
      target: { value: 'password123' },
    });
    
    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));
    
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith({
        variant: "destructive",
        title: "Erreur",
        description: "Le lien de réinitialisation est invalide ou a expiré",
      });
    });
    
    // Ensure onSubmit was not called
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it('calls onSubmit when form is valid', async () => {
    render(
      <ResetPasswordForm
        onSubmit={mockOnSubmit}
        loading={false}
        error={null}
        success={false}
        token={mockToken}
      />
    );
    
    // Fill in valid passwords
    fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
      target: { value: 'password123' },
    });
    
    fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
      target: { value: 'password123' },
    });
    
    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));
    
    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith('password123', mockToken);
    });
  });

  it('shows success message when success is true', () => {
    render(
      <ResetPasswordForm
        onSubmit={mockOnSubmit}
        loading={false}
        error={null}
        success={true}
        token={mockToken}
      />
    );
    
    expect(screen.getByText(/Mot de passe mis à jour/i)).toBeInTheDocument();
    expect(screen.getByText(/Votre mot de passe a été mis à jour avec succès/i)).toBeInTheDocument();
  });
});