'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LogOut } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { clearDrafts } from '@/lib/form-drafts';
import { useAuthStore } from '@/stores/auth-store';
import { AuthCard, AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';
import { logger } from '@/lib/logger';

/**
 * Sign-out confirmation, reached from a link (the role home's fallback). The account menu signs out directly.
 * Built from the same frame and Button as the other auth screens (it had its own hand-made button and spinner).
 */
export default function LogoutPage() {
  useDocumentTitle('Déconnexion');
  const router = useRouter();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const logoutAction = useAuthStore(s => s.logoutAction);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Nobody to sign out: straight to the sign-in page
  useEffect(() => {
    if (!isAuthenticated && !isLoggingOut) router.replace('/login');
  }, [isAuthenticated, isLoggingOut, router]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      // An explicit sign-out removes this user's form drafts, for the next person on a shared workstation
      // (an expired session keeps them: see lib/form-drafts)
      const userId = useAuthStore.getState().user?.id;
      if (userId) clearDrafts(userId);
      await logoutAction();
    } catch (error) {
      logger.error('Logout error:', error);
      setIsLoggingOut(false);
    }
  };

  if (!isAuthenticated && !isLoggingOut) return <SplashSkeleton label="Redirection vers la page de connexion" />;

  return (
    <AuthShell>
      <AuthCard
        icon={LogOut}
        title="Se déconnecter de SIGAO ?"
        description="Votre session sera fermée sur cet appareil. Les brouillons de formulaires enregistrés ici seront supprimés."
        footer={
          <Button asChild variant="ghost" className="w-full">
            <Link href="/dashboard">
              <ArrowLeft aria-hidden="true" />
              Annuler et revenir à SIGAO
            </Link>
          </Button>
        }
      >
        <Button className="w-full" onClick={handleLogout} loading={isLoggingOut}>
          {!isLoggingOut && <LogOut aria-hidden="true" />}
          {isLoggingOut ? 'Déconnexion en cours…' : 'Se déconnecter'}
        </Button>
      </AuthCard>
    </AuthShell>
  );
}
