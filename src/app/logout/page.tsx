'use client';

import { useDocumentTitle } from '@/hooks/use-document-title';
import { useState } from 'react';
import { clearDrafts } from '@/lib/form-drafts';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogOut } from 'lucide-react';

export default function LogoutPage() {
  useDocumentTitle('Déconnexion');
  const { logoutAction } = useAuthStore();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      // An explicit sign-out removes this user's form drafts, for the next person on a shared workstation
      // (an expired session keeps them: see lib/form-drafts)
      const userId = useAuthStore.getState().user?.id;
      if (userId) clearDrafts(userId);
      await logoutAction();
    } catch (error) {
      // Handle any logout errors if needed
      console.error('Logout error:', error);
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="bg-primary-subtle p-3 rounded-full">
              <LogOut className="h-6 w-6 text-primary" />
            </div>
          </div>
          <CardTitle>Déconnexion</CardTitle>
          <CardDescription>Vous allez être déconnecté et redirigé vers la page de connexion.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <p className="text-center text-sm text-muted-foreground">
              Cliquez sur le bouton ci-dessous pour confirmer la déconnexion.
            </p>
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              aria-busy={isLoggingOut}
              className="w-full rounded-md bg-primary px-4 py-2 text-primary-foreground hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
            >
              {isLoggingOut ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent mr-2"></span>
                  Déconnexion en cours…
                </>
              ) : (
                'Se déconnecter maintenant'
              )}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
