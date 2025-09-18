'use client';

import { useState } from 'react';
// @ts-ignore
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, Mail } from 'lucide-react';
import { getApiBaseUrl } from '@/lib/api-config';
import { useToast } from '@/hooks/use-toast';

interface ForgotPasswordFormProps {
  onSubmit: (email: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
}

export function ForgotPasswordForm({ onSubmit, loading, error, success }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState('');
  const router = useRouter();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(email);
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
      <Card className="shadow-2xl border-primary/20">
        <CardHeader className="text-center">
          <Mail className="mx-auto h-12 w-12 text-primary" />
          <CardTitle className="font-headline text-3xl mt-4 text-primary">Vérifiez votre email</CardTitle>
          <CardDescription>
            Si un compte existe avec cette adresse email, vous recevrez un lien pour réinitialiser votre mot de passe.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert className="border-primary/20">
            <AlertTitle>Instructions envoyées</AlertTitle>
            <AlertDescription>
              Veuillez vérifier votre boîte de réception et suivez les instructions pour réinitialiser votre mot de passe.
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
    <Card className="shadow-2xl border-primary/20">
      <CardHeader className="text-center">
        <Mail className="mx-auto h-12 w-12 text-primary" />
        <CardTitle className="font-headline text-3xl mt-4 text-primary">Mot de passe oublié</CardTitle>
        <CardDescription>
          Entrez votre adresse email et nous vous enverrons un lien pour réinitialiser votre mot de passe.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erreur</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          
          <div className="space-y-2">
            <Label htmlFor="email">Adresse email</Label>
            <Input 
              id="email" 
              type="email" 
              placeholder="utilisateur@xcompany.gov.ma" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
              disabled={loading} 
              aria-describedby={error ? "email-error" : undefined}
            />
          </div>
          
          <Button type="submit" className="w-full" loading={loading} disabled={loading || !email}>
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
