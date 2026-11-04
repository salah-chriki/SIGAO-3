'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import type { ResetPasswordWithTokenRequest } from '@/models/password';
import { useAuthStore } from '@/stores/auth-store';

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { logoutAction } = useAuthStore();
  const token = searchParams.get('token');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  // Redirect to login if no token is provided
  useEffect(() => {
    if (!token) {
      router.replace('/login');
    }
  }, [token, router]);

  const handleSubmit = async (data: { newPassword: string; token?: string }) => {
    setLoading(true);
    setError(null);

    try {
      if (!data.token) {
        throw new Error('Le token de réinitialisation est manquant ou invalide');
      }

      // Check password length (backend requires at least 8 characters)
      if (data.newPassword.length < 8) {
        throw new Error('Le mot de passe doit contenir au moins 8 caractères');
      }

      const requestData: ResetPasswordWithTokenRequest = {
        token: data.token,
        newPassword: data.newPassword,
      };

      await passwordApiService.resetPasswordWithToken(requestData);

      setSuccess(true);

      // Always show the localized (French) message rather than the backend's
      // raw English response.message.
      showSuccess('Succès', 'Votre mot de passe a été réinitialisé avec succès.');

      // Perform logout to clear all stores and redirect to login
      setTimeout(async () => {
        try {
          await logoutAction();
        } catch (error) {
          // If logout fails, still redirect to login
          router.push('/login');
        }
      }, 2000);
    } catch (err: any) {
      console.error('Password reset error:', err);

      // Use the error handling system to properly localize the error message
      const errorDetails = handleApiError(err, 'réinitialisation du mot de passe');
      setError(errorDetails.userMessage);

      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <ResetPasswordForm
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
          success={success}
          token={token}
          mode="reset"
        />
      </div>
    </div>
  );
}
