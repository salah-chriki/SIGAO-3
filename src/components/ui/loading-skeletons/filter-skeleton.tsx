'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

interface FilterSkeletonProps {
  filters?: number;
}

export function FilterSkeleton({ filters = 4 }: FilterSkeletonProps) {
  return (
    <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50 shadow-sm">
      {/* Search input skeleton */}
      <div className="grid gap-2 flex-1">
        <Skeleton className="h-4 w-24 rounded-full" />
        <Skeleton className="h-10 w-full rounded-md" />
      </div>

      {/* Dynamic select filters (Direction, Étape, Projet...) */}
      {Array.from({ length: filters }).map((_, i) => (
        <div key={i} className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
      ))}

      {/* Export buttons */}
      <div className="grid gap-2">
        <Skeleton className="h-4 w-20 rounded-full" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-16 rounded-md" />
          <Skeleton className="h-10 w-16 rounded-md" />
        </div>
      </div>
    </div>
  );
}
