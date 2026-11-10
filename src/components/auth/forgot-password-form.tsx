'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, Mail } from 'lucide-react';

interface ForgotPasswordFormProps {
  onSubmit: (email: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
}

export function ForgotPasswordForm({ onSubmit, loading, error, success }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const typed = email.trim();
    const problem = !typed
      ? 'Saisissez votre adresse email.'
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)
        ? 'Saisissez une adresse email valide, par exemple prenom.nom@onssa.gov.ma.'
        : undefined;
    setFieldError(problem);
    if (problem) return document.getElementById('email')?.focus();
    await onSubmit(typed);
  };

  const handleBackToLogin = () => {
    // Check if the user came from the profile page by checking URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const fromProfile = urlParams.get('from') === 'profile';

    if (fromProfile) {
      // If coming from profile page, return to profile
      router.push('/profile');
    } else {
      // Otherwise, go to login page
      router.push('/login');
    }
  };

  if (success) {
    return (
      <Card className="shadow-sm">
        <CardHeader className="text-center">
          <Mail className="mx-auto size-10 text-primary" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Vérifiez votre email</h1>
          <CardDescription>
            Si un compte existe avec cette adresse email, vous recevrez un lien pour réinitialiser votre mot de passe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert className="border-primary-border">
            <AlertTitle>Instructions envoyées</AlertTitle>
            <AlertDescription>
              Veuillez vérifier votre boîte de réception et suivez les instructions pour réinitialiser votre mot de
              passe.
            </AlertDescription>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          <Button onClick={handleBackToLogin} className="w-full" variant="outline">
            Retour à la connexion
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm">
      <CardHeader className="text-center">
        <Mail className="mx-auto size-10 text-primary" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">Mot de passe oublié</h1>
        <CardDescription>
          Entrez votre adresse email et nous vous enverrons un lien pour réinitialiser votre mot de passe.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {error && (
            <Alert id="forgot-error" variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erreur</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <FormField id="email" label="Adresse email" error={fieldError}>
            <Input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="utilisateur@onssa.gov.ma"
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={loading}
              aria-describedby={error ? 'forgot-error' : undefined}
            />
          </FormField>

          <Button type="submit" className="w-full" loading={loading}>
            Envoyer le lien de réinitialisation
          </Button>
        </form>
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        <Button onClick={handleBackToLogin} className="w-full" variant="outline">
          Retour à la connexion
        </Button>
      </CardFooter>
    </Card>
  );
}
