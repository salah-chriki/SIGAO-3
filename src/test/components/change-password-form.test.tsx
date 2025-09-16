/**
 * Unit tests for change password form functionality
 * Tests the ResetPasswordForm component in change mode specifically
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

describe('Change Password Form', () => {
    const mockOnSubmit = vi.fn();
    const mockToast = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();

        // Setup mocks
        (useToast as any).mockReturnValue({
            toast: mockToast,
        });
    });

    const renderChangePasswordForm = (props = {}) => {
        return render(
            <ResetPasswordForm
                onSubmit={mockOnSubmit}
                loading={false}
                error={null}
                success={false}
                mode="change"
                {...props}
            />
        );
    };

    describe('Form Validation', () => {
        describe('Password Matching', () => {
            it('shows error when new passwords do not match', async () => {
                renderChangePasswordForm();

                // Fill in current password
                fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
                    target: { value: 'currentpassword' },
                });

                // Fill in mismatched passwords
                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: 'newpassword123' },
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

                expect(mockOnSubmit).not.toHaveBeenCalled();
            });

            it('allows submission when passwords match', async () => {
                renderChangePasswordForm();

                const currentPassword = 'currentpassword';
                const newPassword = 'newpassword123';

                // Fill in all fields with matching passwords
                fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
                    target: { value: currentPassword },
                });

                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: newPassword },
                });

                fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                    target: { value: newPassword },
                });

                // Submit form
                fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));

                await waitFor(() => {
                    expect(mockOnSubmit).toHaveBeenCalledWith(newPassword, undefined, currentPassword);
                });

                expect(mockToast).not.toHaveBeenCalled();
            });
        });

        describe('Password Strength Requirements', () => {
            it('shows error when new password is too short', async () => {
                renderChangePasswordForm();

                // Fill in current password
                fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
                    target: { value: 'currentpassword' },
                });

                // Fill in short password
                const shortPassword = '123';
                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: shortPassword },
                });

                fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                    target: { value: shortPassword },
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

                expect(mockOnSubmit).not.toHaveBeenCalled();
            });

            it('accepts password with minimum length requirement', async () => {
                renderChangePasswordForm();

                const currentPassword = 'currentpassword';
                const validPassword = 'password123'; // 11 characters, meets minimum

                // Fill in all fields
                fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
                    target: { value: currentPassword },
                });

                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: validPassword },
                });

                fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                    target: { value: validPassword },
                });

                // Submit form
                fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));

                await waitFor(() => {
                    expect(mockOnSubmit).toHaveBeenCalledWith(validPassword, undefined, currentPassword);
                });

                expect(mockToast).not.toHaveBeenCalled();
            });

            it('shows password strength indicator', () => {
                renderChangePasswordForm();

                // Password strength indicator should be present
                expect(screen.getByText('Force du mot de passe')).toBeInTheDocument();
            });
        });

        describe('Current Password Validation', () => {
            it('requires current password field to be filled', () => {
                renderChangePasswordForm();

                // Fill in new passwords but not current password
                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: 'newpassword123' },
                });

                fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                    target: { value: 'newpassword123' },
                });

                // Submit button should be disabled
                const submitButton = screen.getByRole('button', { name: /Mettre à jour le mot de passe/i });
                expect(submitButton).toBeDisabled();
            });

            it('enables submit button when all fields are filled', () => {
                renderChangePasswordForm();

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

                // Submit button should be enabled
                const submitButton = screen.getByRole('button', { name: /Mettre à jour le mot de passe/i });
                expect(submitButton).not.toBeDisabled();
            });

            it('shows validation error when current password is missing on submit attempt', async () => {
                renderChangePasswordForm();

                // Fill in new passwords but leave current password empty
                fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                    target: { value: 'newpassword123' },
                });

                fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                    target: { value: 'newpassword123' },
                });

                // The submit button should be disabled, preventing submission
                const submitButton = screen.getByRole('button', { name: /Mettre à jour le mot de passe/i });
                expect(submitButton).toBeDisabled();

                // Verify onSubmit is not called
                expect(mockOnSubmit).not.toHaveBeenCalled();
            });
        });
    });

    describe('Error Handling Scenarios', () => {
        it('displays server error message when provided', () => {
            const errorMessage = 'Current password is incorrect';
            renderChangePasswordForm({ error: errorMessage });

            expect(screen.getByText('Erreur')).toBeInTheDocument();
            expect(screen.getByText(errorMessage)).toBeInTheDocument();
        });

        it('shows loading state during submission', () => {
            renderChangePasswordForm({ loading: true });

            // All inputs should be disabled during loading
            expect(screen.getByLabelText('Mot de passe actuel')).toBeDisabled();
            expect(screen.getByLabelText('Nouveau mot de passe')).toBeDisabled();
            expect(screen.getByLabelText('Confirmer le mot de passe')).toBeDisabled();

            // Submit button should show loading state (find by type since loading state removes text)
            const submitButton = screen.getByRole('button', { name: '' });
            expect(submitButton).toBeDisabled();
            expect(submitButton).toHaveAttribute('type', 'submit');
        });

        it('handles network errors gracefully', async () => {
            const networkError = 'Network connection failed';
            renderChangePasswordForm({ error: networkError });

            expect(screen.getByText(networkError)).toBeInTheDocument();

            // Form should still be functional after error
            expect(screen.getByLabelText('Mot de passe actuel')).not.toBeDisabled();
            expect(screen.getByLabelText('Nouveau mot de passe')).not.toBeDisabled();
            expect(screen.getByLabelText('Confirmer le mot de passe')).not.toBeDisabled();
        });

        it('clears previous errors when form is resubmitted', async () => {
            // First render with error
            const { rerender } = renderChangePasswordForm({ error: 'Previous error' });
            expect(screen.getByText('Previous error')).toBeInTheDocument();

            // Rerender without error (simulating successful retry)
            rerender(
                <ResetPasswordForm
                    onSubmit={mockOnSubmit}
                    loading={false}
                    error={null}
                    success={false}
                    mode="change"
                />
            );

            expect(screen.queryByText('Previous error')).not.toBeInTheDocument();
        });
    });

    describe('Successful Submission', () => {
        it('shows success message after successful password change', () => {
            renderChangePasswordForm({ success: true });

            expect(screen.getByText('Mot de passe mis à jour')).toBeInTheDocument();
            expect(screen.getByText('Votre mot de passe expiré a été mis à jour avec succès.')).toBeInTheDocument();
            expect(screen.getByText('Vous pouvez maintenant continuer à utiliser l\'application.')).toBeInTheDocument();
        });

        it('shows continue button in success state', () => {
            renderChangePasswordForm({ success: true });

            const continueButton = screen.getByRole('button', { name: /Continuer/i });
            expect(continueButton).toBeInTheDocument();
        });

        it('navigates to dashboard when continue button is clicked', () => {
            renderChangePasswordForm({ success: true });

            const continueButton = screen.getByRole('button', { name: /Continuer/i });
            fireEvent.click(continueButton);

            expect(mockRouterPush).toHaveBeenCalledWith('/dashboard');
        });

        it('calls onSubmit with correct parameters for successful submission', async () => {
            renderChangePasswordForm();

            const currentPassword = 'oldpassword123';
            const newPassword = 'newpassword456';

            // Fill in all fields
            fireEvent.change(screen.getByLabelText('Mot de passe actuel'), {
                target: { value: currentPassword },
            });

            fireEvent.change(screen.getByLabelText('Nouveau mot de passe'), {
                target: { value: newPassword },
            });

            fireEvent.change(screen.getByLabelText('Confirmer le mot de passe'), {
                target: { value: newPassword },
            });

            // Submit form
            fireEvent.click(screen.getByRole('button', { name: /Mettre à jour le mot de passe/i }));

            await waitFor(() => {
                expect(mockOnSubmit).toHaveBeenCalledWith(
                    newPassword,      // new password
                    undefined,        // token (undefined for change mode)
                    currentPassword   // current password
                );
            });
        });
    });

    describe('UI Elements and Accessibility', () => {
        it('displays correct form title and description for change mode', () => {
            renderChangePasswordForm();

            expect(screen.getByText('Changer le mot de passe')).toBeInTheDocument();
            expect(screen.getByText('Votre mot de passe a expiré. Veuillez le mettre à jour pour continuer.')).toBeInTheDocument();
        });

        it('shows current password field with proper label', () => {
            renderChangePasswordForm();

            expect(screen.getByLabelText('Mot de passe actuel')).toBeInTheDocument();
            expect(screen.getByLabelText('Mot de passe actuel')).toHaveAttribute('type', 'password');
        });

        it('has password visibility toggle buttons', () => {
            renderChangePasswordForm();

            // Should have visibility toggle buttons for all password fields
            const toggleButtons = screen.getAllByRole('button', { name: /Afficher le mot de passe|Cacher le mot de passe/i });
            expect(toggleButtons).toHaveLength(3); // current, new, confirm password fields
        });

        it('toggles password visibility when toggle button is clicked', () => {
            renderChangePasswordForm();

            const currentPasswordField = screen.getByLabelText('Mot de passe actuel');
            const toggleButtons = screen.getAllByRole('button', { name: /Afficher le mot de passe/i });

            // Initially password should be hidden
            expect(currentPasswordField).toHaveAttribute('type', 'password');

            // Click toggle button for current password (first one)
            fireEvent.click(toggleButtons[0]);

            // Password should now be visible
            expect(currentPasswordField).toHaveAttribute('type', 'text');
        });

        it('shows back to login button with correct text', () => {
            renderChangePasswordForm();

            expect(screen.getByRole('button', { name: /Retour à la connexion/i })).toBeInTheDocument();
        });

        it('navigates to dashboard when back button is clicked in change mode', () => {
            renderChangePasswordForm();

            const backButton = screen.getByRole('button', { name: /Retour à la connexion/i });
            fireEvent.click(backButton);

            expect(mockRouterPush).toHaveBeenCalledWith('/dashboard');
        });
    });
});