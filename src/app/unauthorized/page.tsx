'use client';

import { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from '@/components/ui/skeleton';
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";

// Loading skeleton component that follows UI/UX best practices
function UnauthorizedPageSkeleton() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary/5 to-destructive/5 p-4">
      <Card className="w-full max-w-md text-center" role="status" aria-label="Chargement de la page d'autorisation">
        <CardHeader>
          <div className="mx-auto bg-destructive/10 p-3 rounded-full w-fit">
            <Skeleton className="h-12 w-12 rounded-full" />
          </div>
          <div className="space-y-2 mt-4">
            <Skeleton className="h-6 w-48 mx-auto" />
            <Skeleton className="h-4 w-64 mx-auto" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="pt-4 flex justify-center">
            <Skeleton className="h-10 w-48 rounded-full" />
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

export default function UnauthorizedPage() {
  const [isLoading, setIsLoading] = useState(true);

  // Simulate a brief loading state for better UX
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 300);

    return () => clearTimeout(timer);
  }, []);

  // Show loading skeleton while initializing
  if (isLoading) {
    return <UnauthorizedPageSkeleton />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-primary/5 to-destructive/5 p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto bg-destructive/10 p-3 rounded-full w-fit">
            <ShieldAlert className="h-12 w-12 text-destructive" />
          </div>
          <CardTitle className="mt-4">Accès non autorisé</CardTitle>
          <CardDescription>
            Vous n'avez pas les permissions nécessaires pour accéder à cette page.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button asChild className="w-full">
            <Link href="/dashboard" className="flex items-center justify-center gap-2">
              <ArrowLeft className="h-4 w-4" />
              Retourner au tableau de bord
            </Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}