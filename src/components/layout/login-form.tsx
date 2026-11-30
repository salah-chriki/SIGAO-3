'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, LogIn } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { safeReturnPath } from '@/lib/return-path';
import { loginErrorMessage } from '@/lib/login-error';
import { AUTH_TITLES } from '@/lib/auth-copy';
import { logger } from '@/lib/logger';
import { AuthCard } from '@/components/auth/auth-shell';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';

interface LoginFormProps {
  from?: string | null;
}

/**
 * The sign-in form. Once the credentials are accepted the whole screen becomes the ONSSA splash (« Ouverture de
 * votre espace ») while the start-up data loads, then the user goes straight on: no artificial wait, and `replace`
 * so the browser's Back button doesn't return to a sign-in form for a session that is open.
 */
export default function LoginForm({ from }: LoginFormProps) {
  const router = useRouter();
  const login = useAuthStore(s => s.login);
  // On as soon as the API accepts the credentials, while login() still checks the password and loads the data
  const signedIn = useAuthStore(s => s.isAuthenticated);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [isPending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return; // a second Enter while signing in
    setError(null);
    // a pasted e-mail often carries a space; the password is sent exactly as typed
    const typedEmail = email.trim();
    const missing = {
      email: typedEmail ? undefined : 'Saisissez votre adresse email.',
      password: password ? undefined : 'Saisissez votre mot de passe.',
    };
    setFieldErrors(missing);
    if (missing.email || missing.password) {
      document.getElementById(missing.email ? 'email' : 'password')?.focus();
      return;
    }
    startTransition(async () => {
      try {
        await login({ email: typedEmail, password });
        setLeaving('Ouverture de votre espace');
        // Back to the page the user was on when the session ended (and to its saved draft)
        router.replace(safeReturnPath(from) ?? '/dashboard');
      } catch (err) {
        // The store is already loading /change-password (expired password): keep the screen covered meanwhile
        if (err instanceof Error && err.message === 'PASSWORD_EXPIRED_REDIRECT') {
          setLeaving('Votre mot de passe doit être changé');
          return;
        }

        const status = (err as { status?: number } | null)?.status;
        if (status === 400 || status === 401) {
          logger.warn('Login refused', { status });
          // A refused password is not kept on screen: the user types it again
          setPassword('');
          requestAnimationFrame(() => passwordRef.current?.focus());
        } else {
          logger.error('Login error:', err);
        }
        // One message, in one place: the alert above the form (role=alert, read out by screen readers). No toast on
        // top of it — the same error used to appear three times (alert + two toasts).
        setError(loginErrorMessage(err));
      }
    });
  };

  const forgotHref = from === 'profile' ? '/forgot-password?from=profile' : '/forgot-password';

  // Credentials accepted: the screen is covered until the next page paints
  const overlayLabel = leaving ?? (isPending && signedIn ? 'Connexion réussie, ouverture de votre espace' : null);
  if (overlayLabel) {
    return (
      <div className="fixed inset-0 z-[100] bg-background">
        <SplashSkeleton label={overlayLabel} />
      </div>
    );
  }

  return (
    <AuthCard
      title={AUTH_TITLES.login.title}
      description={AUTH_TITLES.login.description}
      footer={
        <>
          <Link
            href={forgotHref}
            className="mx-auto inline-flex min-h-6 items-center rounded-sm text-sm font-medium text-primary-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Mot de passe oublié ?
          </Link>
          <p className="text-pretty text-center text-sm text-muted-foreground">
            Compte bloqué ou désactivé ? Contactez votre administrateur fonctionnel.
          </p>
        </>
      }
    >
      <form
        onSubmit={handleLogin}
        className="space-y-6"
        noValidate
        aria-describedby={error ? 'login-error' : undefined}
      >
        {error && (
          <Alert id="login-error" variant="destructive" className="animate-in fade-in-50 motion-reduce:animate-none">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertTitle>Connexion impossible</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <FormField id="email" label="Adresse email" error={fieldErrors.email}>
          <Input
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="prenom.nom@onssa.gov.ma"
            value={email}
            onChange={e => {
              setEmail(e.target.value);
              setError(null);
              if (fieldErrors.email) setFieldErrors(previous => ({ ...previous, email: undefined }));
            }}
            disabled={isPending}
          />
        </FormField>
        <FormField id="password" label="Mot de passe" error={fieldErrors.password}>
          <PasswordInput
            ref={passwordRef}
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={e => {
              setPassword(e.target.value);
              setError(null);
              if (fieldErrors.password) setFieldErrors(previous => ({ ...previous, password: undefined }));
            }}
            disabled={isPending}
          />
        </FormField>
        <Button type="submit" className="w-full" loading={isPending}>
          {!isPending && <LogIn aria-hidden="true" />}
          {isPending ? 'Vérification…' : 'Se connecter'}
        </Button>
      </form>
    </AuthCard>
  );
}
