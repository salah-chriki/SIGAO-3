'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AdminPasswordResetForm } from '@/components/admin/admin-password-reset-form';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import { withAuth } from '@/hooks/withAuth';
import { AuthCardSkeleton } from '@/components/ui/loading-skeletons';
import { KeyRound, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHasHydrated } from '@/hooks/use-has-hydrated';

function AdminPasswordResetPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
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
      const errorDetails = handleApiError(err, 'réinitialisation de mot de passe');
      setError(errorDetails.userMessage);

      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
    } finally {
      setLoading(false);
    }
  };

  // Filter out admin users for security (admins should not be able to reset other admins' passwords)
  const nonAdminUsers = allUsers.filter(u => u.role !== 'Admin');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <AdminPasswordResetForm
          onSubmit={handleSubmit}
          loading={loading}
          error={error}
          success={success}
          users={nonAdminUsers}
          disabled={user?.role === 'Consultant'}
        />
      </div>
      <div className="mt-4">
        <Button variant="outline" onClick={() => router.push('/users')} className="flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" />
          Retour à la gestion des utilisateurs
        </Button>
      </div>
    </div>
  );
}

export default withAuth(AdminPasswordResetPage, ['Admin', 'Consultant']);
