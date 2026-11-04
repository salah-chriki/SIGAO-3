'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import type { ChangePasswordRequest } from '@/models/password';

export default function ChangePasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, token, isAuthenticated, logoutAction } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showErrorWithoutTitle } = useErrorHandler();
  // Redirect to login if not authenticated
  useEffect(() => {
    if (!token) {
      router.replace('/login');
    }
  }, [isAuthenticated, token, user, router]);

  const handleSubmit = async (data: { currentPassword?: string; newPassword: string }) => {
    setLoading(true);
    setError(null);

    try {
      if (!token) {
        throw new Error("Token d'authentification manquant");
      }

      const requestData: ChangePasswordRequest = {
        currentPassword: data.currentPassword || '',
        newPassword: data.newPassword,
      };

      await passwordApiService.changePassword(requestData, token);

      setSuccess(true);

      // Show success toast (localized — ignore the backend's English message)
      toast({
        title: 'Succès',
        description: 'Votre mot de passe a été mis à jour avec succès.',
      });

      // Always perform logout to clear all stores and redirect to login for security
      setTimeout(async () => {
        try {
          await logoutAction();
        } catch (error) {
          // If logout fails, still redirect to login
          router.push('/login');
        }
      }, 2000);
    } catch (err: any) {
      console.error('Change password error:', err);

      // Use the error handling system to properly localize the error message
      const errorDetails = handleApiError(err, 'changement de mot de passe');
      setError(errorDetails.userMessage);

      // Show only the error message without the "Erreur" title
      showErrorWithoutTitle(errorDetails.userMessage);
    } finally {
      setLoading(false);
    }
  };

  // Don't render anything if not authenticated (will redirect)
  if (!token) {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <ResetPasswordForm onSubmit={handleSubmit} loading={loading} error={error} success={success} mode="change" />
      </div>
    </div>
  );
}
