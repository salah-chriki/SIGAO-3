'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, KeyRound, LogIn, LogOut } from 'lucide-react';
import { AuthCard } from '@/components/auth/auth-shell';
import { PasswordRequirements } from './password-strength-indicator';
import { AUTH_TITLES } from '@/lib/auth-copy';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput, newPasswordErrors } from '@/components/ui/password-input';

interface ResetPasswordFormProps {
  onSubmit: (data: { currentPassword?: string; newPassword: string; token?: string }) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  token?: string;
  mode?: 'reset' | 'change';
  /**
   * change mode, when the password has expired or must be changed (first sign-in, reset by an administrator): the
   * user can't go back into the app, so the way out is signing out rather than « Retour ».
   */
  forced?: boolean;
  /** The way out, set by the page: back to the profile or to sign-in, or sign out (forced change) */
  back?: { href: string; label: string } | { onClick: () => void; label: string };
  /** On the success card: sign in now instead of waiting for the automatic redirect */
  onContinue?: () => void;
}

type FieldErrors = { currentPassword?: string; password?: string; confirmPassword?: string };

export function ResetPasswordForm({
  onSubmit,
  loading,
  error,
  success,
  token,
  mode = 'reset',
  forced = false,
  back,
  onContinue,
}: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const copy = mode === 'change' ? AUTH_TITLES.change : AUTH_TITLES.reset;

  // Errors on the fields themselves, with the same rules as the server (lib/password-rules)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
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
      if (!token) return; // the page shows « lien invalide » without a token
      await onSubmit({ newPassword: password, token });
    } else {
      await onSubmit({ currentPassword, newPassword: password });
    }
  };

  const backControl = back ? (
    'href' in back ? (
      <Button asChild variant="ghost" className="w-full">
        <Link href={back.href}>
          <ArrowLeft aria-hidden="true" />
          {back.label}
        </Link>
      </Button>
    ) : (
      <Button variant="ghost" className="w-full" onClick={back.onClick} disabled={loading}>
        <LogOut aria-hidden="true" />
        {back.label}
      </Button>
    )
  ) : undefined;

  if (success) {
    return (
      <AuthCard
        icon={CheckCircle2}
        tone="success"
        title="Mot de passe mis à jour"
        description={
          mode === 'change'
            ? 'Votre nouveau mot de passe est enregistré. Pour votre sécurité, reconnectez-vous avec lui.'
            : 'Votre nouveau mot de passe est enregistré. Connectez-vous avec lui.'
        }
      >
        <div className="space-y-4">
          <p role="status" className="text-center text-sm text-muted-foreground">
            Redirection vers la page de connexion dans quelques secondes…
          </p>
          {onContinue && (
            <Button className="w-full" onClick={onContinue}>
              <LogIn aria-hidden="true" />
              Se connecter maintenant
            </Button>
          )}
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      icon={KeyRound}
      tone={forced ? 'warning' : 'primary'}
      title={copy.title}
      description={copy.description}
      footer={backControl}
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
        aria-describedby={error ? 'password-form-error' : undefined}
      >
        {forced && !error && (
          <Alert variant="warning" role="status">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Changement obligatoire</AlertTitle>
            <AlertDescription>
              Votre mot de passe a expiré ou doit être renouvelé. Choisissez-en un nouveau pour accéder à SIGAO.
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert id="password-form-error" variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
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

        <FormField id="password" label="Nouveau mot de passe" required error={fieldErrors.password}>
          <PasswordInput
            name="new-password"
            autoComplete="new-password"
            aria-describedby="password-rules"
            value={password}
            onChange={e => setPassword(e.target.value)}
            disabled={loading}
          />
        </FormField>

        <PasswordRequirements id="password-rules" password={password} />

        <FormField
          id="confirmPassword"
          label="Confirmer le nouveau mot de passe"
          required
          error={fieldErrors.confirmPassword}
        >
          <PasswordInput
            name="confirm-password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            disabled={loading}
          />
        </FormField>

        <Button type="submit" className="w-full" loading={loading}>
          {loading ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe'}
        </Button>
      </form>
    </AuthCard>
  );
}
