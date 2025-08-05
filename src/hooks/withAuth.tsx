
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import type { UserRole } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';

const LoadingScreen = () => (
    <div className="p-8 space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-96" />
    </div>
);


export function withAuth<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  allowedRoles?: UserRole[]
) {
  const WithAuthComponent: React.FC<P> = (props) => {
    const router = useRouter();
    const { user, isAuthenticated, restoreSession } = useAuthStore();
    
    useEffect(() => {
        const checkAuth = async () => {
            const sessionRestored = await restoreSession();
            if (!sessionRestored) {
                router.replace('/login');
                return;
            }
            if (allowedRoles && user && !allowedRoles.includes(user.role)) {
                router.replace('/unauthorized');
            }
        };

        if (!isAuthenticated) {
           checkAuth();
        } else if (allowedRoles && user && !allowedRoles.includes(user.role)) {
            router.replace('/unauthorized');
        }
    }, [user, isAuthenticated, router, restoreSession]);

    if (!isAuthenticated || !user) {
      return <LoadingScreen />;
    }

    return <WrappedComponent {...props} />;
  };
  
  WithAuthComponent.displayName = `withAuth(${WrappedComponent.displayName || WrappedComponent.name || 'Component'})`;

  return WithAuthComponent;
}

