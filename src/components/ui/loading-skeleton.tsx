
'use client';

import { cn } from '@/lib/utils';
import { Card, CardContent } from './card';

interface LoadingSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
    // You can add any specific props for your skeleton here if needed
}

export function LoadingSkeleton({ className, ...props }: LoadingSkeletonProps) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md bg-muted/70",
        className
      )}
      {...props}
    />
  );
}

export function DashboardPageSkeleton() {
    return (
        <div className="p-4 md:p-8 space-y-6">
            <div className="flex justify-between items-center">
                <div className="space-y-2">
                    <LoadingSkeleton className="h-9 w-72" />
                    <LoadingSkeleton className="h-5 w-96" />
                </div>
                <LoadingSkeleton className="h-10 w-36" />
            </div>

            <div className="space-y-4">
                 <div className="flex items-center gap-4">
                    <LoadingSkeleton className="h-9 w-9" />
                    <LoadingSkeleton className="h-8 w-64" />
                </div>
                <Card>
                    <CardContent className="p-4">
                         <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            <LoadingSkeleton className="h-44" />
                            <LoadingSkeleton className="h-44" />
                            <LoadingSkeleton className="h-44" />
                        </div>
                    </CardContent>
                </Card>
            </div>
             <div className="space-y-4">
                 <div className="flex items-center gap-4">
                    <LoadingSkeleton className="h-9 w-9" />
                    <LoadingSkeleton className="h-8 w-48" />
                </div>
                <Card>
                    <CardContent className="p-4">
                         <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            <LoadingSkeleton className="h-44" />
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
