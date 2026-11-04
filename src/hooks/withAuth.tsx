'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import type { UserRole } from '@/lib/types';
import { RouteSkeleton } from '@/components/ui/loading-skeletons';
import { usePasswordStatus } from '@/hooks/use-password-status';

export function withAuth<P extends object>(WrappedComponent: React.ComponentType<P>, allowedRoles?: UserRole[]) {
  const WithAuthComponent: React.FC<P> = props => {
    const router = useRouter();
    const { user, isAuthenticated, restoreSession, token } = useAuthStore();

    // Check password status
    usePasswordStatus();

    useEffect(() => {
      const checkAuth = async () => {
        if (token) {
          const sessionRestored = await restoreSession();
          if (!sessionRestored) {
            router.replace('/login');
            return;
          }
        } else {
          router.replace('/login');
          return;
        }

        // This check needs to be inside the async function after user is confirmed.
        if (
          allowedRoles &&
          useAuthStore.getState().user &&
          !allowedRoles.includes(useAuthStore.getState().user!.role)
        ) {
          router.replace('/unauthorized');
          return;
        }
      };

      if (!isAuthenticated) {
        checkAuth();
      } else if (user) {
        if (allowedRoles && !allowedRoles.includes(user.role)) {
          router.replace('/unauthorized');
          return;
        }
      }
    }, [user, isAuthenticated, router, restoreSession, token, allowedRoles]);

    // While the session is checked, or the redirect to /login or /unauthorized runs: the skeleton of the page that
    // was asked for, so it doesn't turn into another page's placeholder first
    if (!isAuthenticated || !user || (allowedRoles && !allowedRoles.includes(user.role))) {
      return <RouteSkeleton />;
    }

    return <WrappedComponent {...props} />;
  };

  WithAuthComponent.displayName = `withAuth(${WrappedComponent.displayName || WrappedComponent.name || 'Component'})`;

  return WithAuthComponent;
}
