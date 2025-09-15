'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { getApiBaseUrl } from '@/lib/api-config';
import { useToast } from '@/hooks/use-toast';

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { toast } = useToast();

  // Redirect to login if no token is provided
  useEffect(() => {
    if (!token) {
      router.replace('/login');
    }
  }, [token, router]);

  const handleSubmit = async (password: string, resetToken: string) => {
    setLoading(true);
    setError(null);
    
    try {
      // Validate inputs before sending request
      if (!resetToken || typeof resetToken !== 'string') {
        throw new Error('Le token de réinitialisation est manquant ou invalide');
      }
      
      if (!password || typeof password !== 'string') {
        throw new Error('Le mot de passe est manquant ou invalide');
      }
      
      // Check password length (backend requires at least 8 characters)
      if (password.length < 8) {
        throw new Error('Le mot de passe doit contenir au moins 8 caractères');
      }
      
      const API_URL = getApiBaseUrl();
      // Use the correct field name expected by the backend (NewPassword)
      const requestBody = { 
        token: resetToken, 
        NewPassword: password
      };
      
      // Log request for debugging
      console.log('Sending password reset request:', {
        url: `${API_URL}/auth/reset-password-with-token`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: requestBody,
      });
      
      const response = await fetch(`${API_URL}/auth/reset-password-with-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });
      
      // Log response for debugging
      console.log('Password reset response:', {
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers),
      });
      
      if (!response.ok) {
        let errorMessage = 'Échec de la réinitialisation du mot de passe';
        
        try {
          const errorData = await response.json();
          console.log('Error response data:', errorData);
          
          // Handle the specific backend error format
          if (errorData.errors && errorData.errors.NewPassword) {
            // Get the first error message for NewPassword
            errorMessage = errorData.errors.NewPassword[0] || errorMessage;
          } else if (errorData.message) {
            errorMessage = errorData.message;
          } else if (errorData.title) {
            errorMessage = errorData.title;
          }
        } catch (parseError) {
          // If we can't parse the error response, use the status text
          errorMessage = response.statusText || errorMessage;
        }
        
        throw new Error(errorMessage);
      }
      
      setSuccess(true);
    } catch (err) {
      console.error('Password reset error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Une erreur inconnue est survenue';
      setError(errorMessage);
      
      toast({
        variant: "destructive",
        title: "Erreur",
        description: errorMessage,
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
        />
      </div>
    </div>
  );
}