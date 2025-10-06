'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AdminPasswordResetForm } from '@/components/admin/admin-password-reset-form';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { passwordApiService } from '@/lib/password-api-service';
import { withAuth } from '@/hooks/withAuth';
import type { User } from '@/lib/types';

function AdminPasswordResetPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const { user, token, allUsers, fetchUsers } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Ensure stores are loaded when component mounts
  useEffect(() => {
    const loadStoreData = async () => {
      try {
        await useAuthStore.getState().fetchUsers();
      } catch (error) {
        console.error('Error loading store data:', error);
      }
    };

    loadStoreData();
  }, []);

  const handleSubmit = async (data: { userId: string; newPassword: string }) => {
    setLoading(true);
    setError(null);
    
    try {
      if (!token) {
        throw new Error("Token d'authentification manquant");
      }
      
      const response = await passwordApiService.resetUserPassword(data, token);
      
      setSuccess(true);
      
      showSuccess("Succès", response.message || "Le mot de passe a été réinitialisé avec succès.");
    } catch (err: any) {
      console.error('Admin password reset error:', err);
      const errorDetails = handleApiError(err, 'réinitialisation de mot de passe');
      setError(errorDetails.userMessage);
      
      toast({
        variant: "destructive",
        title: "Erreur",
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
        />
      </div>
      <div className="mt-4">
        <button 
          onClick={() => router.push('/dashboard/admin/users')}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          Retour à la gestion des utilisateurs
        </button>
      </div>
    </div>
  );
}

export default withAuth(AdminPasswordResetPage, ['Admin']);