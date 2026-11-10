'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AdminPasswordResetForm } from '@/components/admin/admin-password-reset-form';
import { useAuthStore } from '@/stores/auth-store';
import { categorizeError } from '@/lib/error-handling';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import { withAuth } from '@/hooks/withAuth';
import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';
import { KeyRound, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { useDocumentTitle } from '@/hooks/use-document-title';

function AdminPasswordResetPage() {
  const router = useRouter();
  useDocumentTitle('Réinitialiser un mot de passe');

  const { showSuccess } = useErrorHandler();
  const { user, token, allUsers, fetchUsers } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const hasHydrated = useHasHydrated();

  // Ensure stores are loaded when component mounts.
  // NOTE: this hook must be declared BEFORE any early return, otherwise it is
  // never registered and isDataLoading stays true forever (infinite skeleton).
  useEffect(() => {
    const loadStoreData = async () => {
      try {
        setIsDataLoading(true);
        await useAuthStore.getState().fetchUsers();
      } catch (error) {
        console.error('Error loading store data:', error);
      } finally {
        setIsDataLoading(false);
      }
    };

    loadStoreData();
  }, []);

  // Show loading skeleton while data is being fetched
  if (!hasHydrated || isDataLoading) {
    return <AuthCardSkeleton label="Chargement de la réinitialisation" icon={KeyRound} fields={2} trailingButton />;
  }

  const handleSubmit = async (data: { userId: string; newPassword: string }) => {
    setLoading(true);
    setError(null);

    try {
      if (!token) {
        throw new Error("Token d’authentification manquant");
      }

      await passwordApiService.resetUserPassword(data, token);

      setSuccess(true);

      showSuccess('Succès', 'Le mot de passe a été réinitialisé avec succès.');
    } catch (err: any) {
      console.error('Admin password reset error:', err);
      // One message, in the alert above the fields (it was also shown in two toasts)
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  // Filter out admin users for security (admins should not be able to reset other admins' passwords)
  const nonAdminUsers = allUsers.filter(u => u.role !== 'Admin');

  return (
    // Inside the app's page frame: it used to add a full window height under the header, with the way back below
    // the fold
    <div className="mx-auto w-full max-w-md space-y-4">
      <nav aria-label="Fil d’Ariane" className="text-sm text-muted-foreground">
        <Button variant="link" className="h-auto px-0" onClick={() => router.push('/users')}>
          <ArrowLeft aria-hidden="true" />
          Retour aux utilisateurs
        </Button>
      </nav>
      <div>
        <AdminPasswordResetForm
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
          success={success}
          onReset={() => {
            setSuccess(false);
            setError(null);
          }}
          users={nonAdminUsers}
          disabled={user?.role === 'Consultant'}
        />
      </div>
    </div>
  );
}

export default withAuth(AdminPasswordResetPage, ['Admin', 'Consultant']);
