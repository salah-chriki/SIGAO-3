'use client';

import { useState } from 'react';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import type { ForgotPasswordRequest } from '@/models/password';

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();

  const handleSubmit = async (email: string) => {
    setLoading(true);
    setError(null);
    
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