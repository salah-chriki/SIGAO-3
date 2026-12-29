'use client';

import { useState, useEffect } from 'react';
import { KeyRound } from 'lucide-react';
import { AdminPasswordResetForm } from '@/components/admin/admin-password-reset-form';
import { useAuthStore } from '@/stores/auth-store';
import { categorizeError } from '@/lib/error-handling';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import { withAuth } from '@/hooks/withAuth';
import { FormCardSkeleton } from '@/components/ui/loading-skeletons';
import { LoadingRegion } from '@/components/ui/loading-skeletons/loading-region';
import { PageHeader } from '@/components/ui/page-header';
import { PAGE_STACK } from '@/lib/page-frames';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { logger } from '@/lib/logger';

function AdminPasswordResetPage() {
  useDocumentTitle('Réinitialiser un mot de passe');

  const { showSuccess } = useErrorHandler();
  const { user, token, allUsers } = useAuthStore();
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
        logger.error('Error loading store data:', error);
      } finally {
        setIsDataLoading(false);
      }
    };

    loadStoreData();
  }, []);

  // Same header and frame as « Créer un utilisateur »: this page used to be a sign-in style card centred in the
  // window, with its own title inside the card and the way back above it
  const header = (
    <PageHeader
      back={{ href: '/users', label: 'Retour aux utilisateurs' }}
      breadcrumbs={[
        { label: 'Utilisateurs', href: '/users' },
        { label: 'Réinitialiser un mot de passe', icon: KeyRound },
      ]}
      title="Réinitialiser un mot de passe"
      description="Choisissez un utilisateur et saisissez son nouveau mot de passe. Les comptes administrateurs ne sont pas proposés."
    />
  );

  // Show loading skeleton while data is being fetched
  if (!hasHydrated || isDataLoading) {
    return (
      <div className={PAGE_STACK}>
        {header}
        <LoadingRegion label="Chargement de la réinitialisation" className="max-w-2xl">
          <FormCardSkeleton fields={3} />
        </LoadingRegion>
      </div>
    );
  }

  const handleSubmit = async (data: { userId: string; newPassword: string }) => {
    setLoading(true);
    setError(null);

    try {
      if (!token) {
        throw new Error('Token d’authentification manquant');
      }

      await passwordApiService.resetUserPassword(data, token);

      setSuccess(true);

      showSuccess('Succès', 'Le mot de passe a été réinitialisé avec succès.');
    } catch (err: any) {
      logger.error('Admin password reset error:', err);
      // One message, in the alert above the fields (it was also shown in two toasts)
      setError(categorizeError(err).userMessage);
    } finally {
      setLoading(false);
    }
  };

  // Filter out admin users for security (admins should not be able to reset other admins' passwords)
  const nonAdminUsers = allUsers.filter(u => u.role !== 'Admin');

  return (
    <div className={PAGE_STACK}>
      {header}
      <div className="max-w-2xl">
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
