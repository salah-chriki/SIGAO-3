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

  describe('Change password mode', () => {
    it('shows current password field in change mode', () => {
      render(
        <ResetPasswordForm
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
          mode="change"
        />
      );
      
      expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();
      expect(screen.getByText(/Changer le mot de passe/i)).toBeInTheDocument();
      expect(screen.getByText(/Votre mot de passe a expiré/i)).toBeInTheDocument();
    });

    it('requires current password in change mode', async () => {
      render(
        <ResetPasswordForm
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
          mode="change"
        />
      );
      
      // Fill in new passwords but not current password
      fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      // Button should be disabled when current password is missing
      const submitButton = screen.getByRole('button', { name: /Mettre à jour le mot de passe/i });
      expect(submitButton).toBeDisabled();
      
      // Now fill in current password and try to submit with empty current password to test validation
      fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
        target: { value: 'current' },
      });
      
      // Clear current password to trigger validation
      fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
        target: { value: '' },
      });
      
      // Try to submit (this should be prevented by the disabled state)
      expect(submitButton).toBeDisabled();
      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('calls onSubmit with current password in change mode', async () => {
      render(
        <ResetPasswordForm
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
          mode="change"
        />
      );
      
      // Fill in all required fields
      fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
        target: { value: 'currentpassword' },
      });
      
      fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      // Submit form
      fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));
      
      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith('newpassword123', undefined, 'currentpassword');
      });
    });

    it('shows appropriate success message in change mode', () => {
      render(
        <ResetPasswordForm
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={true}
          mode="change"
        />
      );
      
      expect(screen.getByText(/Mot de passe mis à jour/i)).toBeInTheDocument();
      expect(screen.getByText(/Votre mot de passe expiré a été mis à jour avec succès/i)).toBeInTheDocument();
      expect(screen.getByText(/Vous pouvez maintenant continuer à utiliser l'application/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Continuer/i })).toBeInTheDocument();
    });

    it('button is disabled when current password is missing in change mode', () => {
      render(
        <ResetPasswordForm
          onSubmit={mockOnSubmit}
          loading={false}
          error={null}
          success={false}
          mode="change"
        />
      );
      
      // Fill in new passwords but not current password
      fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
        target: { value: 'newpassword123' },
      });
      
      const submitButton = screen.getByRole('button', { name: /Mettre à jour le mot de passe/i });
      expect(submitButton).toBeDisabled();
    });
  });
});