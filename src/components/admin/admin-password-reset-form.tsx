'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { passwordApiService } from '@/lib/password-api-service';
import type { ResetPasswordRequest, AdminResetFormProps } from '@/models/password';
import type { User } from '@/lib/types';
import { AlertCircle, CheckCircle, KeyRound } from 'lucide-react';

export function AdminPasswordResetForm({ onSubmit, loading, error, success, users }: AdminResetFormProps) {
  const { toast } = useToast();
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validation
    if (!selectedUserId) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Veuillez sélectionner un utilisateur",
      });
      return;
    }

    if (!newPassword) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Le nouveau mot de passe est requis",
      });
      return;
    }

    if (newPassword.length < 8) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Le mot de passe doit contenir au moins 8 caractères",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Les mots de passe ne correspondent pas",
      });
      return;
    }

    try {
      const requestData: ResetPasswordRequest = {
        userId: selectedUserId,
        newPassword
      };

      await onSubmit(requestData);
    } catch (err) {
      console.error('Admin password reset error:', err);
      toast({
        variant: "destructive",
        title: "Erreur",
        description: "Échec de la réinitialisation du mot de passe",
      });
    }
  };

  const selectedUser = users.find(u => u.id === selectedUserId);

  if (success) {
    return (
      <Card className="shadow-2xl border-primary/20">
        <CardHeader className="text-center">
          <CheckCircle className="mx-auto h-12 w-12 text-primary" />
          <CardTitle className="font-headline text-3xl mt-4 text-primary">Mot de passe réinitialisé</CardTitle>
          <CardDescription>
            Le mot de passe de l'utilisateur a été réinitialisé avec succès.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert className="border-primary/20">
            <AlertTitle>Succès</AlertTitle>
            <AlertDescription>
              Le mot de passe de {selectedUser?.fullName || 'l\'utilisateur'} a été mis à jour.
            </AlertDescription>
          </Alert>
          <div className="mt-6 flex justify-center">
            <Button onClick={() => {
              setSelectedUserId('');
              setNewPassword('');
              setConfirmPassword('');
              // Reset success state by calling onSubmit with empty data
              onSubmit({} as ResetPasswordRequest);
            }}>
              Réinitialiser un autre utilisateur
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-2xl border-primary/20">
      <CardHeader className="text-center">
        <KeyRound className="mx-auto h-12 w-12 text-primary" />
        <CardTitle className="font-headline text-3xl mt-4 text-primary">
          Réinitialisation de mot de passe (Admin)
        </CardTitle>
        <CardDescription>
          Réinitialisez le mot de passe d'un utilisateur en tant qu'administrateur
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
            <Label htmlFor="user">Utilisateur *</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={loading}>
              <SelectTrigger id="user">
                <SelectValue placeholder="Sélectionner un utilisateur" />
              </SelectTrigger>
              <SelectContent>
                {users
                  .filter(u => u.role !== 'Admin') // Don't show other admins for security
                  .map(user => (
                    <SelectItem key={user.id} value={user.id}>
                      {user.fullName} ({user.email})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="newPassword">Nouveau mot de passe *</Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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
                {showPassword ? <KeyRound className="text-foreground" /> : <KeyRound className="text-foreground" />}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Le mot de passe doit contenir au moins 8 caractères.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirmer le mot de passe *</Label>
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
                {showConfirmPassword ? <KeyRound className="text-foreground" /> : <KeyRound className="text-foreground" />}
              </Button>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full"
            loading={loading}
            disabled={loading || !selectedUserId || !newPassword || !confirmPassword}
          >
            Réinitialiser le mot de passe
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}