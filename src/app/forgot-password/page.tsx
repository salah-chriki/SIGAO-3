'use client';

import { useState } from 'react';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import type { ForgotPasswordRequest } from '@/models/password';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Mail } from 'lucide-react';

// Loading skeleton component that follows UI/UX best practices
function ForgotPasswordSkeleton() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <Card className="shadow-xl border-primary/20 w-full max-w-md" role="status" aria-label="Chargement de la page de réinitialisation de mot de passe">
          <CardHeader className="text-center pb-6">
            <div className="relative mx-auto mb-4">
              <div className="absolute inset-0 bg-primary/20 rounded-full blur-md animate-pulse"></div>
              <Mail className="relative h-12 w-12 text-primary mx-auto" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-6 w-48 mx-auto" />
              <Skeleton className="h-4 w-64 mx-auto" />
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-6">
              <div className="space-y-2">
                <Skeleton className="h-4 w-16" />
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

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const [isPageLoading, setIsPageLoading] = useState(true);

  // Simulate page loading for better UX
  useState(() => {
    const timer = setTimeout(() => {
      setIsPageLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  });

  const handleSubmit = async (email: string) => {
    setLoading(true);
    setError(null);
    
    try {
      const requestData: ForgotPasswordRequest = { email };
      const response = await passwordApiService.forgotPassword(requestData);
      
      setSuccess(true);
      
      showSuccess("Succès", response.message || "Un email de réinitialisation a été envoyé à votre adresse.");
    } catch (err: any) {
      console.error('Forgot password error:', err);
      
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
    return <ForgotPasswordSkeleton />;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <ForgotPasswordForm 
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
          success={success}
        />
      </div>
    </div>
  );
}