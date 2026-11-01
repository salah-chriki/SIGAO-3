'use client';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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
