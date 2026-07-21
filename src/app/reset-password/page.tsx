'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import type { ResetPasswordWithTokenRequest } from '@/models/password';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Lock } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';

// Loading skeleton component that follows UI/UX best practices
function ResetPasswordSkeleton() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Card className="shadow-xl border-primary/20 w-full max-w-md" role="status" aria-label="Chargement de la page de réinitialisation de mot de passe">
          <CardHeader className="text-center pb-6">
            <div className="relative mx-auto mb-4">
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-md animate-pulse"></div>
              <Lock className="relative h-12 w-12 text-primary mx-auto" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-6 w-48 mx-auto" />
              <Skeleton className="h-4 w-64 mx-auto" />
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-6">
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full rounded-md" />
              </div>
              <Skeleton className="h-10 w-full rounded-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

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
  const [isPageLoading, setIsPageLoading] = useState(true);

  // Simulate page loading for better UX
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsPageLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, []);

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
        newPassword: data.newPassword
      };
      
      await passwordApiService.resetPasswordWithToken(requestData);

      setSuccess(true);
      
      // Always show the localized (French) message rather than the backend's
      // raw English response.message.
      showSuccess("Succès", "Votre mot de passe a été réinitialisé avec succès.");
      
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
        variant: "destructive",
        title: "Erreur",
        description: errorDetails.userMessage,
      });
    } finally {
      setLoading(false);
    }
  };

  // Show loading skeleton while initializing
  if (isPageLoading) {
    return <ResetPasswordSkeleton />;
  }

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