'use client';

import { useDocumentTitle } from '@/hooks/use-document-title';
import { useState } from 'react';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { categorizeError } from '@/lib/error-handling';
import { passwordApiService } from '@/lib/password-api-service';
import type { ForgotPasswordRequest } from '@/models/password';

export default function ForgotPasswordPage() {
  useDocumentTitle('Mot de passe oublié');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { showSuccess } = useErrorHandler();
  const handleSubmit = async (email: string) => {
    setLoading(true);
    setError(null);

    try {
      const requestData: ForgotPasswordRequest = { email };
      await passwordApiService.forgotPassword(requestData);

      setSuccess(true);

      showSuccess('Succès', 'Un email de réinitialisation a été envoyé à votre adresse.');
    } catch (err: any) {
      console.error('Forgot password error:', err);

      // One message, in the alert above the field (it was also shown in two toasts)
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <ForgotPasswordForm onSubmit={handleSubmit} loading={loading} error={error} success={success} />
      </div>
    </div>
  );
}
