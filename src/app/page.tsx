'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function LoadingScreen() {
    return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-br from-background to-muted p-4">
            <Card className="w-full max-w-md shadow-xl border-primary/20">
                <CardContent className="p-8">
                    <div className="flex flex-col items-center space-y-6">
                        <div className="relative">
                            <Image
                                src="/images/onssa.png"
                                alt="ONSSA"
                                width={150}
                                height={150}
                                className="relative mx-auto object-contain"
                                priority
                            />
                        </div>
                        
                        <div className="text-center space-y-2">
                            <Skeleton className="h-8 w-32 mx-auto" />
                            <Skeleton className="h-4 w-64 mx-auto" />
                        </div>
                        
                        <div className="w-full space-y-4 pt-4">
                            <div className="space-y-3">
                                <Skeleton className="h-3 w-full" />
                                <Skeleton className="h-3 w-5/6" />
                                <Skeleton className="h-3 w-4/6" />
                            </div>
                            
                            <div className="pt-4 space-y-3">
                                <Skeleton className="h-10 w-full rounded-full" />
                                <Skeleton className="h-10 w-full rounded-full" />
                            </div>
                        </div>
                        
                        <div className="flex items-center justify-center pt-6">
                            <Skeleton className="h-4 w-32" />
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <div className="pt-8 text-center">
                <Skeleton className="h-4 w-48 mx-auto" />
            </div>
        </div>
    );
}

export default function HomePage() {
  const router = useRouter();
  const { restoreSession } = useAuthStore();
  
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