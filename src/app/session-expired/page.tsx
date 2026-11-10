'use client';

import { useDocumentTitle } from '@/hooks/use-document-title';
import { useEffect } from 'react';
import Image from 'next/image';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function SessionExpiredPage() {
  useDocumentTitle('Session expirée');
  const { logoutAction } = useAuthStore();

  useEffect(() => {
    setTimeout(() => {
      logoutAction();
    }, 2000);
  }, [logoutAction]);

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-br from-background to-muted p-4">
      <Card className="w-full max-w-md shadow-lg border-primary-border">
        <CardContent className="p-8">
          <div className="flex flex-col items-center space-y-6">
            <div className="relative">
              <Image
                src="/images/onssa.png"
                alt="ONSSA"
                width={120}
                height={120}
                className="relative mx-auto object-contain"
                priority
              />
            </div>
            <div className="text-center space-y-2">
              <div className="text-2xl font-semibold text-primary">Session expirée</div>
              <div className="text-muted-foreground">Déconnexion…</div>
            </div>
            <div className="w-full space-y-4 pt-4">
              <div className="space-y-3">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
                <Skeleton className="h-3 w-4/6" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
