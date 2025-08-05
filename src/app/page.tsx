
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { Skeleton } from '@/components/ui/skeleton';

function LoadingScreen() {
    return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background">
            <div className="space-y-4 w-full max-w-md">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full mt-4" />
            </div>
        </div>
    );
}


export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, restoreSession } = useAuthStore();
  
  useEffect(() => {
    const checkAuth = async () => {
        const sessionRestored = await restoreSession();
        if (sessionRestored) {
            router.replace('/dashboard');
        } else {
            router.replace('/login');
        }
    };
    checkAuth();
  }, [restoreSession, router]);

  return <LoadingScreen />;
}
