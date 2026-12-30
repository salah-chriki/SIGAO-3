'use client';

import { cn } from '@/lib/utils';
import { usePendingSkeleton } from './loading-gate';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'circle' | 'rect' | 'text';
}

// A placeholder shape: hidden from assistive technology, which hears the surrounding LoadingRegion instead
function Skeleton({ className, variant = 'default', ...props }: SkeletonProps) {
  usePendingSkeleton();
  const baseClasses = 'animate-pulse motion-reduce:animate-none rounded-md bg-muted';

  const variantClasses = {
    default: '',
    circle: 'rounded-full',
    rect: 'rounded-none',
    text: 'rounded-full h-4',
  };

  return <div aria-hidden="true" className={cn(baseClasses, variantClasses[variant], className)} {...props} />;
}

export { Skeleton };
