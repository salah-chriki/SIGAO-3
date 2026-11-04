import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// The pieces the page skeletons are built from. Each mirrors the real component's box (heights, paddings, borders),
// so the content lands where the placeholder was instead of pushing the page around.

// Varied bar widths, so a table or a list reads as text rather than a grid of identical blocks
const CELL_WIDTHS = ['w-16', 'w-28', 'w-20', 'w-24', 'w-14', 'w-32', 'w-20', 'w-16'];

/** The h1 block of a page: optional back button, title, one-line description */
export function PageHeaderSkeleton({ back = false, className }: { back?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-4', className)}>
      {back && <Skeleton className="h-10 w-10 shrink-0" />}
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-9 w-full max-w-md md:h-10" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
    </div>
  );
}

/** A list page's card header: icon, title and description, with room for action buttons on the right */
export function CardTitleSkeleton({ actions = 0 }: { actions?: number }) {
  return (
    <CardHeader>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-center gap-4">
          <Skeleton className="h-8 w-8 shrink-0" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
        {actions > 0 && (
          <div className="flex gap-2">
            {Array.from({ length: actions }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-40" />
            ))}
          </div>
        )}
      </div>
    </CardHeader>
  );
}

interface FilterSkeletonProps {
  /** Select filters after the search field */
  filters?: number;
  /** The CSV / Excel export buttons at the end of the bar */
  showExport?: boolean;
}

/** The muted filter bar above a list: search field, select filters, export buttons */
export function FilterSkeleton({ filters = 4, showExport = true }: FilterSkeletonProps) {
  return (
    <div className="mb-4 flex flex-col gap-4 rounded-lg border bg-muted/50 p-4 md:flex-row">
      {Array.from({ length: filters + 1 }).map((_, i) => (
        <div key={i} className="grid flex-1 gap-2">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      {showExport && (
        <div className="grid gap-2">
          <Skeleton className="h-4 w-20 rounded-full" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-16" />
            <Skeleton className="h-10 w-16" />
          </div>
        </div>
      )}
    </div>
  );
}

interface TableSkeletonProps {
  columns: number;
  rows?: number;
  /** Column indexes holding a badge (status, priority), drawn as a pill */
  badgeColumns?: number[];
  align?: 'left' | 'center';
}

/** A bordered data table: header row and body rows, with the same cell paddings as the real table */
export function TableSkeleton({ columns, rows = 8, badgeColumns = [], align = 'left' }: TableSkeletonProps) {
  const cellAlign = align === 'center' ? 'mx-auto' : '';

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow>
            {Array.from({ length: columns }).map((_, i) => (
              <TableHead key={i}>
                <Skeleton className={cn('h-4 w-20 rounded-full', cellAlign)} />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, row) => (
            <TableRow key={row}>
              {Array.from({ length: columns }).map((_, col) => (
                <TableCell key={col}>
                  <Skeleton
                    className={cn(
                      'rounded-full',
                      badgeColumns.includes(col) ? 'h-6 w-20' : cn('h-4', CELL_WIDTHS[(row + col) % CELL_WIDTHS.length]),
                      cellAlign
                    )}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** A form: labelled fields in one or two columns, then the action buttons */
export function FormSkeleton({ fields = 5, columns = 1 }: { fields?: number; columns?: 1 | 2 }) {
  return (
    <div className="space-y-6">
      <div className={cn('grid gap-6', columns === 2 && 'md:grid-cols-2')}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-28 rounded-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Skeleton className="h-10 w-28" />
        <Skeleton className="h-10 w-36" />
      </div>
    </div>
  );
}

/** A row of KPI cards: label, big number, caption */
export function KpiGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={cn('grid gap-4 md:grid-cols-2', count === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i}>
          <CardContent className="space-y-3 p-6">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-28 rounded-full" />
              <Skeleton className="h-4 w-4" />
            </div>
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-40 max-w-full rounded-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
