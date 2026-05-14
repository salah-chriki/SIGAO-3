'use client';

import LoginForm from '@/components/layout/login-form';
import { LoginSkeleton } from '@/components/ui/loading-skeletons';
import { useAuthStore } from '@/stores/auth-store';
import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

export default function LoginPage() {
  const { isAuthenticated } = useAuthStore();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // If the user is already authenticated, redirect them to the dashboard or previous page
    if (isAuthenticated) {
      const fromParam = searchParams?.get('from');
      router.replace(fromParam || '/dashboard');
      return;
    }

    // Simulate a brief loading state check
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, [isAuthenticated, router, searchParams]);

  if (isLoading || isAuthenticated) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <div className="w-full max-w-md">
          <LoginSkeleton />
        </div>
      </main>
    );
  }

  // Pass the 'from' parameter to the LoginForm component
  const fromParam = searchParams?.get('from');

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        <LoginForm from={fromParam} />
      </div>
    </main>
  );
}
