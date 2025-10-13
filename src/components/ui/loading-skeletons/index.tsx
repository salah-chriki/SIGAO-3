'use client';

import { cn } from '@/lib/utils';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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

// Enhanced skeleton components
interface TextSkeletonProps {
  className?: string;
  lines?: number;
  width?: string | number;
}

export function TextSkeleton({ className, lines = 1, width = "full" }: TextSkeletonProps) {
  const widthClass = width === "full" ? "w-full" : `w-${width}`;
  
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton 
          key={i} 
          className={cn(
            "h-4 rounded-full",
            i === lines - 1 ? widthClass : "w-full"
          )} 
        />
      ))}
    </div>
  );
}

interface CardSkeletonProps {
  className?: string;
  showHeader?: boolean;
  showFooter?: boolean;
  contentLines?: number;
}

export function CardSkeleton({ 
  className, 
  showHeader = false, 
  showFooter = false,
  contentLines = 3 
}: CardSkeletonProps) {
  return (
    <Card className={className}>
      {showHeader && (
        <CardHeader>
          <Skeleton className="h-6 w-3/4 mb-2" />
          <Skeleton className="h-4 w-full" />
        </CardHeader>
      )}
      <CardContent className="p-4">
        <TextSkeleton lines={contentLines} />
      </CardContent>
      {showFooter && (
        <CardFooter>
          <Skeleton className="h-8 w-24" />
        </CardFooter>
      )}
    </Card>
  );
}

interface DashboardPageSkeletonProps {
  sections?: number;
}

export function DashboardPageSkeleton({ sections = 3 }: DashboardPageSkeletonProps) {
  return (
    <div className="p-4 md:p-8 space-y-6">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>

      {/* Sections */}
      {Array.from({ length: sections }).map((_, i) => (
        <div key={i} className="space-y-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-6 w-48" />
          </div>
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, j) => (
                  <CardSkeleton key={j} className="h-44" />
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ))}
    </div>
  );
}

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export function TableSkeleton({ rows = 5, columns = 5 }: TableSkeletonProps) {
  return (
    <Table className="border rounded-lg overflow-hidden shadow-sm">
      <TableHeader className="bg-muted/50">
        <TableRow>
          {Array.from({ length: columns }).map((_, i) => (
            <TableHead key={i} className="p-4">
              <Skeleton className="h-4 w-20 rounded-full" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rows }).map((_, i) => (
          <TableRow key={i} className="hover:bg-muted/50">
            {Array.from({ length: columns }).map((_, j) => (
              <TableCell key={j} className="p-4">
                <Skeleton className="h-4 w-16 rounded-full" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

interface FormSkeletonProps {
  fields?: number;
}

export function FormSkeleton({ fields = 5 }: FormSkeletonProps) {
  return (
    <div className="space-y-6">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <div className="flex justify-end gap-2 pt-4">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-24" />
      </div>
    </div>
  );
}

interface FilterSkeletonProps {
  filters?: number;
}

export function FilterSkeleton({ filters = 4 }: FilterSkeletonProps) {
  return (
    <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
      {Array.from({ length: filters }).map((_, i) => (
        <div key={i} className="grid gap-2 flex-1">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export * from './dashboard-skeleton';
export * from './table-skeleton';
export * from './form-skeleton';
export * from './filter-skeleton';
export * from './login-skeleton';
export * from './general-skeleton';