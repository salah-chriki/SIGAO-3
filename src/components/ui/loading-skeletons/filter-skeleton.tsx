'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

interface FilterSkeletonProps {
  filters?: number;
}

export function FilterSkeleton({ filters = 5 }: FilterSkeletonProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-6 p-4 border rounded-lg bg-muted/50 shadow-sm">
      {Array.from({ length: filters }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-20 rounded-full" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      ))}
      
      {/* Add export buttons */}
      <div className="space-y-2 flex flex-col justify-end">
        <Skeleton className="h-4 w-16 rounded-full" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      </div>
    </div>
  );
}