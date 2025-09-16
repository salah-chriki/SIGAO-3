'use client';

import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { FileCode2 } from 'lucide-react';

export function LoginSkeleton() {
  return (
    <Card className="shadow-xl border-primary/20 w-full max-w-md">
      <CardHeader className="text-center pb-6">
        <div className="relative mx-auto mb-4">
          <div className="absolute inset-0 bg-primary/20 rounded-full blur-md animate-pulse"></div>
          <FileCode2 className="relative h-12 w-12 text-primary mx-auto" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-6 w-24 mx-auto" />
          <Skeleton className="h-4 w-64 mx-auto" />
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
          <Skeleton className="h-10 w-full rounded-full" />
        </div>
      </CardContent>
      <CardFooter className="flex flex-col items-center justify-center pt-4 border-t">
        <div className="w-full space-y-2">
          <Skeleton className="h-4 w-32 mx-auto" />
          <Skeleton className="h-4 w-64 mx-auto" />
        </div>
      </CardFooter>
    </Card>
  );
}