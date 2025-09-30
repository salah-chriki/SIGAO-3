'use client';

import { useState, useEffect } from 'react';
// @ts-ignore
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
  const { user, token, isAuthenticated } = useAuthStore();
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
        throw new Error('Token d\'authentification manquant');
      }
      
      const requestData: ChangePasswordRequest = {
        currentPassword: data.currentPassword || '',
        newPassword: data.newPassword
      };
      
      const response = await passwordApiService.changePassword(requestData, token);
      
      // Check if response contains an error message
      if (response.message && 
          (response.message.toLowerCase().includes('current password is incorrect') || 
           response.message.toLowerCase().includes('mot de passe actuel est incorrect') ||
           response.message.toLowerCase().includes('password is incorrect') ||
           response.message.toLowerCase().includes('new password must be different') ||
           response.message.toLowerCase().includes('le nouveau mot de passe doit être différent') ||
           response.message.toLowerCase().includes('nouveau mot de passe doit être différent'))) {
        // Handle this as an error
        throw new Error(response.message);
      }
      
      setSuccess(true);
      
      // Show success toast
      toast({
        title: "Succès",
        description: response.message || "Votre mot de passe a été mis à jour avec succès.",
      });
      
      // Check if user came from profile page
      const fromProfile = searchParams?.get('from') === 'profile';
      
      // Redirect to login page or profile page after a short delay
      setTimeout(() => {
        if (fromProfile) {
          router.push('/profile');
        } else {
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
  if (!token ) {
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
          mode="change"
        />
      </div>
    </div>
  );
}