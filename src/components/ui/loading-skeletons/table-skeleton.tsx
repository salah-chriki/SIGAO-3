'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export function TableSkeleton({ rows = 5, columns = 5 }: TableSkeletonProps) {
  return (
    <div className="border rounded-lg overflow-hidden shadow-sm">
      <div className="p-4 border-b bg-muted/50">
        <div className="flex gap-4">
          {Array.from({ length: columns }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-32 rounded-full" />
          ))}
        </div>
      </div>
      <div className="divide-y">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex gap-4 p-4 items-center">
            {Array.from({ length: columns }).map((_, j) => (
              <Skeleton key={j} className="h-4 w-32 rounded-full" />
            ))}
          </div>
        ))}
      </div>
      
      {/* Add pagination skeleton at the bottom */}
      <div className="p-4 border-t bg-muted/30 flex items-center justify-between">
        <Skeleton className="h-8 w-32" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-8 rounded" />
          <Skeleton className="h-8 w-8 rounded" />
          <Skeleton className="h-8 w-8 rounded" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>
    </div>
  );
}