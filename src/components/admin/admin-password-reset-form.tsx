'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput, NEW_PASSWORD_HINT, newPasswordErrors } from '@/components/ui/password-input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import type { AdminResetFormProps } from '@/models/password';
import { AlertCircle, CheckCircle } from 'lucide-react';

type FieldErrors = { user?: string; newPassword?: string; confirmPassword?: string };

export function AdminPasswordResetForm({
  onSubmit,
  onReset,
  loading,
  error,
  success,
  users,
  disabled,
}: AdminResetFormProps & {
  /** Back to an empty form for another user (it used to call onSubmit with no data: a request to the API). */
  onReset?: () => void;
}) {
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Errors on the fields (they were toasts); the API's own refusal comes back in `error`, shown above
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = newPasswordErrors(newPassword, confirmPassword);
    const next: FieldErrors = {
      user: selectedUserId ? undefined : 'Choisissez l’utilisateur.',
      newPassword: pw.password,
      confirmPassword: pw.confirmation,
    };
    setFieldErrors(next);
    const first = (['user', 'newPassword', 'confirmPassword'] as const).find(k => next[k]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    await onSubmit({ userId: selectedUserId, newPassword });
  };

  const selectedUser = users.find(u => u.id === selectedUserId);
  // the list can be long: searchable, by name or e-mail
  const userOptions = users.map(u => ({ value: u.id, label: `${u.fullName} (${u.email})` }));

  if (success) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="size-5 shrink-0 text-success" aria-hidden="true" />
            Mot de passe réinitialisé
          </CardTitle>
          <CardDescription>Le mot de passe de l’utilisateur a été réinitialisé avec succès.</CardDescription>
        </CardHeader>
        <CardContent>
          <Alert role="status" className="border-primary-border">
            <AlertTitle>Succès</AlertTitle>
            <AlertDescription>
              Le mot de passe de {selectedUser?.fullName || 'l’utilisateur'} a été mis à jour. Communiquez-le-lui par un
              canal sûr.
            </AlertDescription>
          </Alert>
          <div className="mt-6 flex">
            <Button
              onClick={() => {
                setSelectedUserId('');
                setNewPassword('');
                setConfirmPassword('');
                setFieldErrors({});
                onReset?.();
              }}
            >
              Réinitialiser un autre utilisateur
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nouveau mot de passe</CardTitle>
        <CardDescription>Communiquez-le ensuite à l’utilisateur par un canal sûr.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Le mot de passe n’a pas été réinitialisé</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* the account and its new password on one line: the three fields are one group */}
          <div className="grid gap-4 lg:grid-cols-3">
            <FormField id="user" label="Utilisateur" required error={fieldErrors.user}>
              {control => (
                <SearchableSelect
                  {...control}
                  value={selectedUserId || undefined}
                  onChange={setSelectedUserId}
                  options={userOptions}
                  placeholder="Sélectionner un utilisateur…"
                  searchPlaceholder="Rechercher un utilisateur…"
                  disabled={loading || disabled}
                />
              )}
            </FormField>

            <FormField
              id="newPassword"
              label="Nouveau mot de passe"
              hint={NEW_PASSWORD_HINT}
              required
              error={fieldErrors.newPassword}
            >
              <PasswordInput
                name="new-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                disabled={loading || disabled}
              />
            </FormField>

            <FormField
              id="confirmPassword"
              label="Confirmer le mot de passe"
              required
              error={fieldErrors.confirmPassword}
            >
              <PasswordInput
                name="confirm-password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                disabled={loading || disabled}
              />
            </FormField>
          </div>

          {!disabled && (
            <div className="flex justify-end">
              <Button type="submit" className="max-sm:w-full" loading={loading}>
                Réinitialiser le mot de passe
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
