'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { SplashSkeleton } from '@/components/ui/loading-skeletons';

export default function HomePage() {
  const router = useRouter();
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);

  // StoreProvider has already restored the session before rendering this page, so the outcome is known here;
  // restoring it a second time would only repeat the start-up requests still in flight
  useEffect(() => {
    router.replace(isAuthenticated ? '/dashboard' : '/login');
  }, [isAuthenticated, router]);

  return <SplashSkeleton label="Redirection en cours" />;
}
