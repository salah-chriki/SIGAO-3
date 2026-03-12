'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface GeneralSkeletonProps {
  variant?: 'page' | 'section' | 'card' | 'list';
  className?: string;
}

export function GeneralSkeleton({ variant = 'page', className }: GeneralSkeletonProps) {
  switch (variant) {
    case 'page':
      return (
        <div className={cn("flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-br from-background to-muted p-4", className)}>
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
        </div>
      );
      
    case 'section':
      return (
        <div className={cn("space-y-6 p-6", className)}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-6 w-48" />
          </div>
          <Card>
            <CardContent className="p-6">
              <div className="space-y-4">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-4/6" />
                <div className="pt-4 flex gap-3">
                  <Skeleton className="h-8 w-24 rounded-full" />
                  <Skeleton className="h-8 w-24 rounded-full" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      );
      
    case 'card':
      return (
        <Card className={cn("shadow-sm", className)}>
          <CardHeader className="pb-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-1/2 mt-2" />
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
              <div className="flex justify-between pt-4">
                <Skeleton className="h-8 w-20 rounded-full" />
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </div>
          </CardContent>
        </Card>
      );
      
    case 'list':
      return (
        <div className={cn("space-y-3", className)}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="p-4 shadow-sm">
              <div className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </Card>
          ))}
        </div>
      );
  }
}