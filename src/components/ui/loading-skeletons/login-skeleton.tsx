'use client';

import Image from 'next/image';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function LoginSkeleton() {
  return (
    <Card className="shadow-xl border-primary/20 w-full max-w-md">
      <CardHeader className="text-center pb-6">
        <div className="relative mx-auto mb-4">
          <Image
            src="/images/onssa.png"
            alt="ONSSA"
            width={150}
            height={150}
            className="relative mx-auto object-contain"
            priority
          />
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
