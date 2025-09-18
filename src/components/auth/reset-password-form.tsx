'use client';

import { useState, useEffect } from 'react';
// @ts-ignore
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, KeyRound, Eye, EyeOff } from 'lucide-react';
import { PasswordStrengthIndicator } from './password-strength-indicator';
import { useToast } from '@/hooks/use-toast';

interface ResetPasswordFormProps {
  onSubmit: (data: { currentPassword?: string; newPassword: string; token?: string }) => Promise<void>;
  loading: boolean;
  error: string | null;
  success: boolean;
  token?: string;
  mode?: 'reset' | 'change';
}

export function ResetPasswordForm({ onSubmit, loading, error, success, token, mode = 'reset' }: ResetPasswordFormProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate password strength
    if (password.length < 8) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Le mot de passe doit contenir au moins 8 caractères",
      });
      return;
    }

    // Check for password confirmation match
    if (password !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Les mots de passe ne correspondent pas",
      });
      return;
    }

    // Mode-specific validation
    if (mode === 'reset') {
      // Additional validation to ensure we have a valid token for reset mode
      if (!token || typeof token !== 'string') {
        toast({
          variant: "destructive",
          title: "Erreur",
          description: "Le lien de réinitialisation est invalide ou a expiré",
        });
        return;
      }
      await onSubmit({ newPassword: password, token });
    } else if (mode === 'change') {
      // Validate current password is provided for change mode
      if (!currentPassword) {
        toast({
          variant: "destructive",
          title: "Erreur",
          description: "Le mot de passe actuel est requis",
        });
        return;
      }
      await onSubmit({ currentPassword, newPassword: password });
    }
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

  // For reset mode, automatically redirect to login after success
  useEffect(() => {
    if (success && mode === 'reset') {
      const timer = setTimeout(() => {
        router.push('/login');
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [success, mode, router]);

  if (success) {
    return (
      <Card className="shadow-2xl border-primary/20">
        <CardHeader className="text-center">
          <KeyRound className="mx-auto h-12 w-12 text-primary" />
          <CardTitle className="font-headline text-3xl mt-4 text-primary">Mot de passe mis à jour</CardTitle>
          <CardDescription>
            {mode === 'change'
              ? "Votre mot de passe expiré a été mis à jour avec succès."
              : "Votre mot de passe a été mis à jour avec succès."
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert className="border-primary/20">
            <AlertTitle>Succès</AlertTitle>
            <AlertDescription>
              {mode === 'change'
                ? "Vous serez redirigé vers la page de connexion pour vous connecter avec votre nouveau mot de passe."
                : "Vous serez redirigé vers la page de connexion dans quelques secondes."
              }
            </AlertDescription>
          </Alert>
        </CardContent>
        <CardFooter className="flex flex-col gap-2">
          {/* Only show the button for change mode, not for reset mode */}
          {mode === 'change' && (
            <Button onClick={handleBackToLogin} className="w-full">
              Continuer
            </Button>
          )}
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="shadow-2xl border-primary/20">
      <CardHeader className="text-center">
        <KeyRound className="mx-auto h-12 w-12 text-primary" />
        <CardTitle className="font-headline text-3xl mt-4 text-primary">
          {mode === 'change' ? 'Changer le mot de passe' : 'Réinitialiser le mot de passe'}
        </CardTitle>
        <CardDescription>
          {mode === 'change'
            ? "Votre mot de passe a expiré. Veuillez le mettre à jour pour continuer."
            : "Veuillez entrer un nouveau mot de passe pour votre compte."
          }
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

          {mode === 'change' && (
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Mot de passe actuel</Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  disabled={loading}
                  aria-label={showCurrentPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
                >
                  {showCurrentPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="password">Nouveau mot de passe</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                className="pr-10"
                minLength={8}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
                aria-label={showPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
              >
                {showPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Le mot de passe doit contenir au moins 8 caractères.
            </p>
          </div>

          <PasswordStrengthIndicator password={password} />

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                className="pr-10"
                minLength={8}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                disabled={loading}
                aria-label={showConfirmPassword ? "Cacher le mot de passe" : "Afficher le mot de passe"}
              >
                {showConfirmPassword ? <EyeOff className="text-foreground" /> : <Eye className="text-foreground" />}
              </Button>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full"
            loading={loading}
            disabled={loading || !password || !confirmPassword || (mode === 'change' && !currentPassword)}
          >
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