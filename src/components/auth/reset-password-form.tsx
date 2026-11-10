'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, KeyRound } from 'lucide-react';
import { PasswordStrengthIndicator } from './password-strength-indicator';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput, PASSWORD_MIN_LENGTH, newPasswordErrors } from '@/components/ui/password-input';

interface ResetPasswordFormProps {
  onSubmit: (data: { currentPassword?: string; newPassword: string; token?: string }) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  token?: string;
  mode?: 'reset' | 'change';
}

type FieldErrors = { currentPassword?: string; password?: string; confirmPassword?: string };

export function ResetPasswordForm({
  onSubmit,
  loading,
  error,
  success,
  token,
  mode = 'reset',
}: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const router = useRouter();

  // Errors on the fields themselves (they used to be toasts that vanished after a few seconds)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = newPasswordErrors(password, confirmPassword);
    const next: FieldErrors = {
      currentPassword: mode === 'change' && !currentPassword ? 'Saisissez votre mot de passe actuel.' : undefined,
      password:
        pw.password ??
        (mode === 'change' && currentPassword && password === currentPassword
          ? 'Le nouveau mot de passe doit être différent de l’actuel.'
          : undefined),
      confirmPassword: pw.confirmation,
    };
    setFieldErrors(next);
    const first = (['currentPassword', 'password', 'confirmPassword'] as const).find(k => next[k]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    if (mode === 'reset') {
      if (!token) return; // the page sends a link without token back to sign-in
      await onSubmit({ newPassword: password, token });
    } else {
      await onSubmit({ currentPassword, newPassword: password });
    }
  };

  const handleBackToLogin = () => {
    // Check if the user came from the profile page by checking URL parameters
    const fromProfile = new URLSearchParams(window.location.search).get('from') === 'profile';
    router.push(fromProfile ? '/profile' : '/login');
  };

  // For reset mode, automatically redirect to login after success
  useEffect(() => {
    if (success && mode === 'reset') {
      const timer = setTimeout(() => router.push('/login'), 2000);
      return () => clearTimeout(timer);
    }
  }, [success, mode, router]);

  if (success) {
    return (
      <Card className="shadow-sm">
        <CardHeader className="text-center">
          <KeyRound className="mx-auto size-10 text-primary" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Mot de passe mis à jour</h1>
          <CardDescription>
            {mode === 'change'
              ? 'Votre mot de passe a été mis à jour avec succès.'
              : 'Votre mot de passe a été réinitialisé avec succès.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert role="status" className="border-primary-border">
            <AlertTitle>Succès</AlertTitle>
            <AlertDescription>
              Vous allez être redirigé vers la page de connexion pour vous connecter avec votre nouveau mot de passe.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="text-center">
        <KeyRound className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          {mode === 'change' ? 'Changer le mot de passe' : 'Réinitialiser le mot de passe'}
        </h1>
        <CardDescription>
          {mode === 'change'
            ? 'Saisissez votre mot de passe actuel puis le nouveau.'
            : 'Veuillez entrer un nouveau mot de passe pour votre compte.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {error && (
            <Alert id="password-form-error" variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Le mot de passe n’a pas été modifié</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* lets a password manager attach the new password to the right account */}
          <input type="text" name="username" autoComplete="username" hidden readOnly aria-hidden="true" />

          {mode === 'change' && (
            <FormField id="currentPassword" label="Mot de passe actuel" required error={fieldErrors.currentPassword}>
              <PasswordInput
                name="current-password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                disabled={loading}
              />
            </FormField>
          )}

          <FormField
            id="password"
            label="Nouveau mot de passe"
            hint={`Au moins ${PASSWORD_MIN_LENGTH} caractères.`}
            required
            error={fieldErrors.password}
          >
            <PasswordInput
              name="new-password"
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              disabled={loading}
            />
          </FormField>

          <PasswordStrengthIndicator password={password} />

          <FormField id="confirmPassword" label="Confirmer le mot de passe" required error={fieldErrors.confirmPassword}>
            <PasswordInput
              name="confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              disabled={loading}
            />
          </FormField>

          <Button type="submit" className="w-full" loading={loading}>
            Mettre à jour le mot de passe
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        <Button onClick={handleBackToLogin} className="w-full" variant="outline">
          Retour
        </Button>
      </CardFooter>
    </Card>
  );
}
