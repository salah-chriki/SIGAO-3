'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Mail, MailCheck, Send } from 'lucide-react';
import { AuthCard } from '@/components/auth/auth-shell';
import { AUTH_TITLES } from '@/lib/auth-copy';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface ForgotPasswordFormProps {
  onSubmit: (email: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  /** Back to the empty form, to try another address */
  onRetry?: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The way back: to the profile when the user came from it, otherwise to sign-in. A link, not a scripted button. */
function BackLink() {
  const fromProfile = useSearchParams()?.get('from') === 'profile';
  return (
    <Button asChild variant="ghost" className="w-full">
      <Link href={fromProfile ? '/profile' : '/login'}>
        <ArrowLeft aria-hidden="true" />
        {fromProfile ? 'Retour au profil' : 'Retour à la connexion'}
      </Link>
    </Button>
  );
}

export function ForgotPasswordForm({ onSubmit, loading, error, success, onRetry }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const typed = email.trim();
    const problem = !typed
      ? 'Saisissez votre adresse email.'
      : !EMAIL_PATTERN.test(typed)
        ? 'Saisissez une adresse email valide, par exemple prenom.nom@onssa.gov.ma.'
        : undefined;
    setFieldError(problem);
    if (problem) return document.getElementById('email')?.focus();
    await onSubmit(typed);
  };

  // The same answer whether or not the address has an account, so this page can't be used to find out who has one
  if (success) {
    return (
      <AuthCard
        icon={MailCheck}
        tone="success"
        title="Vérifiez votre messagerie"
        description={
          <>
            Si un compte correspond à <strong className="break-all font-medium text-foreground">{email.trim()}</strong>,
            un email contenant un lien de réinitialisation vient d’y être envoyé.
          </>
        }
        footer={<BackLink />}
      >
        <div role="status" className="space-y-4 text-sm text-muted-foreground">
          <ul className="list-disc space-y-1 pl-5">
            <li>Ouvrez le lien depuis cet email pour choisir un nouveau mot de passe.</li>
            <li>Rien reçu après quelques minutes ? Regardez dans les courriers indésirables.</li>
            <li>Toujours rien ? Vérifiez l’adresse ou contactez votre administrateur fonctionnel.</li>
          </ul>
          {onRetry && (
            <Button variant="outline" className="w-full" onClick={onRetry}>
              <Send aria-hidden="true" />
              Essayer une autre adresse
            </Button>
          )}
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      icon={Mail}
      title={AUTH_TITLES.forgot.title}
      description={AUTH_TITLES.forgot.description}
      footer={<BackLink />}
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-6"
        noValidate
        aria-describedby={error ? 'forgot-error' : undefined}
      >
        {error && (
          <Alert id="forgot-error" variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>L’email n’a pas pu être envoyé</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <FormField id="email" label="Adresse email" error={fieldError}>
          <Input
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="prenom.nom@onssa.gov.ma"
            value={email}
            onChange={e => {
              setEmail(e.target.value);
              if (fieldError) setFieldError(undefined);
            }}
            disabled={loading}
          />
        </FormField>

        <Button type="submit" className="w-full" loading={loading}>
          {!loading && <Send aria-hidden="true" />}
          {loading ? 'Envoi en cours…' : 'Envoyer le lien'}
        </Button>
      </form>
    </AuthCard>
  );
}
