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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Lock } from 'lucide-react';

// Loading skeleton component that follows UI/UX best practices
function ChangePasswordSkeleton() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Card className="shadow-xl border-primary/20 w-full max-w-md" role="status" aria-label="Chargement de la page de changement de mot de passe">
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

export default function ChangePasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, token, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showErrorWithoutTitle } = useErrorHandler();
  const [isPageLoading, setIsPageLoading] = useState(true);

  // Simulate page loading for better UX
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsPageLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, []);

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

  // Show loading skeleton while initializing
  if (isPageLoading) {
    return <ChangePasswordSkeleton />;
  }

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