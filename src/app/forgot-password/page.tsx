'use client';

import { useState } from 'react';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { AuthShell } from '@/components/auth/auth-shell';
import { categorizeError } from '@/lib/error-handling';
import { passwordApiService } from '@/lib/password-api-service';
import { logger } from '@/lib/logger';

export default function ForgotPasswordPage() {
  useDocumentTitle('Mot de passe oublié');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (email: string) => {
    setLoading(true);
    setError(null);
    try {
      await passwordApiService.forgotPassword({ email });
      // The card says it; no toast on top (it repeated the same sentence)
      setSuccess(true);
    } catch (err) {
      logger.error('Forgot password error:', err);
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <ForgotPasswordForm
        onSubmit={handleSubmit}
        loading={loading}
        error={error}
        success={success}
        onRetry={() => {
          setSuccess(false);
          setError(null);
        }}
      />
    </AuthShell>
  );
}
