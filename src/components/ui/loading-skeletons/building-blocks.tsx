import { FILTER_GRID } from '@/lib/page-frames';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

// The pieces the page skeletons are built from. Each mirrors the real component's box (heights, paddings, borders),
// so the content lands where the placeholder was instead of pushing the page around.
//
// Text placeholders keep the line box of the text they stand for: a bar thinner than the line, with vertical margins
// making up the difference (text-sm = 20 px, text-base = 24 px, text-lg = 28 px, text-xl = 28 px).

// Varied bar widths, so a table or a list reads as text rather than a grid of identical blocks
const CELL_WIDTHS = ['w-16', 'w-28', 'w-20', 'w-24', 'w-14', 'w-32', 'w-20', 'w-16'];

/** A form label (text-sm, 20 px line) */
export function LabelSkeleton({ className }: { className?: string }) {
  return <Skeleton className={cn('my-0.5 h-4 w-24 rounded-full', className)} />;
}

interface PageHeaderSkeletonProps {
  /** The back button left of the title */
  back?: boolean;
  /** Widths of the action buttons on the right (they wrap under the title on phones), e.g. ['w-44'] */
  actions?: string[];
  /** The description line under the title */
  description?: boolean;
  /** The breadcrumb line above the title; every page with a way back has one, so it follows `back` by default */
  breadcrumbs?: boolean;
  className?: string;
}

/** The PageHeader of a page: breadcrumbs, optional back button, h1 (24 / 30 px), one-line description, actions */
export function PageHeaderSkeleton({
  back = false,
  actions = [],
  description = true,
  breadcrumbs = back,
  className,
}: PageHeaderSkeletonProps) {
  const header = (
    <div
      className={cn(
        'flex flex-col gap-4 md:flex-row md:flex-wrap md:items-start md:justify-between',
        !breadcrumbs && className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 max-md:flex-none md:min-w-80 md:gap-4">
        {back && <Skeleton className="size-10 shrink-0" />}
        <div className="min-w-0 flex-1 space-y-1">
          {/* the lines' own heights (32 / 36 px, then 24 px): what comes under the header stays where it is */}
          <div className="flex h-8 items-center md:h-9">
            <Skeleton className="h-7 w-full max-w-md" />
          </div>
          {description && (
            <div className="flex h-6 items-center">
              <Skeleton className="h-4 w-full max-w-xl rounded-full" />
            </div>
          )}
        </div>
      </div>
      {actions.length > 0 && (
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2 max-sm:[&>*]:grow">
          {actions.map((width, i) => (
            <Skeleton key={i} className={cn('h-10', width)} />
          ))}
        </div>
      )}
    </div>
  );
  if (!breadcrumbs) return header;
  // PageHeader's space-y-2 between the breadcrumb line (text-sm, 20 px) and the title row
  return (
    <div className={cn('space-y-2', className)}>
      <Skeleton className="my-0.5 h-4 w-48 rounded-full" />
      {header}
    </div>
  );
}

/** The "(n)" count next to a page title (text-2xl / 3xl), while the total is not known yet */
export function TitleCountSkeleton() {
  return <Skeleton className="my-0.5 h-7 w-12 md:my-1" />;
}

/** A CardHeader with a CardTitle (text-lg) and an optional CardDescription */
export function CardTitleSkeleton({
  description = true,
  title = 'w-56',
  className,
}: {
  description?: boolean;
  title?: string;
  className?: string;
}) {
  return (
    <CardHeader className={className}>
      <Skeleton className={cn('my-1 h-5 max-w-full', title)} />
      {description && <Skeleton className="my-0.5 h-4 w-full max-w-md rounded-full" />}
    </CardHeader>
  );
}

interface FilterSkeletonProps {
  /** Select filters after the search field */
  filters?: number;
  /** No search field: only the select filters */
  search?: boolean;
  /** The "Plus de filtres" button in the grid's last cell (/daos) */
  more?: boolean;
  /** The page's own grid columns, as given to its FilterBar */
  className?: string;
}

/**
 * The filters above a list (shared/list-filters FilterBar): the fields in FILTER_GRID, then the line kept for the
 * count and the reset button. On a phone, the first field and the « Filtres » button.
 */
export function FilterSkeleton({ filters = 3, search = true, more = false, className }: FilterSkeletonProps) {
  const fields = filters + (search ? 1 : 0);
  return (
    <div className="mb-1">
      <div className={cn(FILTER_GRID, 'max-md:[&>*:not(:first-child)]:hidden', className)}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="grid gap-2">
            <LabelSkeleton className={i === 0 && search ? 'w-20' : 'w-16'} />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
        {more && <Skeleton className="h-10 w-40 self-end" />}
      </div>
      <div className="mt-2 min-h-15 md:min-h-8">
        <Skeleton className="h-8 w-28 md:hidden" />
      </div>
    </div>
  );
}

/** One column of a TableSkeleton: its responsive visibility and what its cells hold */
export interface SkeletonColumn {
  /** Visibility classes copied from the real column, e.g. 'hidden xl:table-cell' */
  className?: string;
  /** The cell holds a badge (status, priority), drawn as a pill */
  badge?: boolean;
  /** The cell holds two lines (name and role, direction and division) */
  twoLines?: boolean;
  align?: 'left' | 'center' | 'right';
}

interface TableSkeletonProps {
  /** A column count, or one spec per column to follow the real table's hidden columns and badges */
  columns: number | SkeletonColumn[];
  rows?: number;
  /** With a column count: indexes of the columns holding a badge */
  badgeColumns?: number[];
  /** With a column count: alignment of every cell */
  align?: 'left' | 'center';
  /** Background of the header row: the list pages use the card colour, DataTable the subtle muted one */
  header?: 'card' | 'muted';
  /**
   * Below md, DataTable shows each row as a card: draw cards there too, so a phone doesn't get a wide table that
   * turns into a list of cards when the rows arrive
   */
  mobileCards?: boolean;
  className?: string;
}

const ALIGN_BAR = { left: '', center: 'mx-auto', right: 'ml-auto' } as const;

function toColumns(columns: TableSkeletonProps['columns'], badgeColumns: number[], align: 'left' | 'center') {
  if (Array.isArray(columns)) return columns;
  return Array.from({ length: columns }, (_, i): SkeletonColumn => ({ badge: badgeColumns.includes(i), align }));
}

/** The card a DataTable shows for a row below md: reference and badge, then two lines of detail */
export function RowCardSkeleton() {
  return (
    <div className="space-y-2 rounded-md border p-4">
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="my-1 h-4 w-28 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-sm" />
      </div>
      <Skeleton className="my-0.5 h-4 w-full max-w-xs rounded-full" />
      <Skeleton className="my-0.5 h-4 w-40 rounded-full" />
    </div>
  );
}

/** A bordered data table: header row and body rows, with the same cell paddings as the real table */
export function TableSkeleton({
  columns,
  rows = 8,
  badgeColumns = [],
  align = 'left',
  header = 'card',
  mobileCards = false,
  className,
}: TableSkeletonProps) {
  const specs = toColumns(columns, badgeColumns, align);

  // Hidden from assistive tech: the region around it already says « Chargement… », and an empty table announced as a
  // real one misleads (tests waiting for the list's table found this one too)
  return (
    <div aria-hidden="true" className={className}>
      {mobileCards && (
        <div className="space-y-3 md:hidden">
          {Array.from({ length: Math.min(rows, 4) }).map((_, i) => (
            <RowCardSkeleton key={i} />
          ))}
        </div>
      )}
      <div className={cn('overflow-hidden rounded-md border', mobileCards && 'hidden md:block')}>
        <Table>
          <TableHeader className={header === 'muted' ? 'bg-muted-subtle' : 'border-b bg-card'}>
            <TableRow>
              {specs.map((col, i) => (
                <TableHead key={i} className={col.className}>
                  <Skeleton className={cn('my-0.5 h-4 w-20 rounded-full', ALIGN_BAR[col.align ?? 'left'])} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rows }).map((_, row) => (
              <TableRow key={row}>
                {specs.map((col, i) => {
                  const width = CELL_WIDTHS[(row + i) % CELL_WIDTHS.length];
                  const bar = ALIGN_BAR[col.align ?? 'left'];
                  return (
                    <TableCell key={i} className={col.className}>
                      {col.badge ? (
                        <Skeleton className={cn('h-6 w-20 rounded-sm', bar)} />
                      ) : col.twoLines ? (
                        <div className="space-y-1">
                          <Skeleton className={cn('my-0.5 h-4 rounded-full', width, bar)} />
                          <Skeleton className={cn('my-0.5 h-3 w-12 rounded-full', bar)} />
                        </div>
                      ) : (
                        <Skeleton className={cn('my-0.5 h-4 rounded-full', width, bar)} />
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** A form: labelled fields in one or two columns, then the action buttons */
export function FormSkeleton({ fields = 5, columns = 1 }: { fields?: number; columns?: 1 | 2 | 3 }) {
  return (
    <div className="space-y-6">
      <div className={cn('grid gap-4', columns === 2 && 'md:grid-cols-2', columns === 3 && 'lg:grid-cols-3')}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <LabelSkeleton className="w-28" />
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

/** A row of KPI cards, shaped like KpiCard: title and icon, big number (text-2xl), caption (text-xs) */
export function KpiGridSkeleton({ count = 4, trend = false }: { count?: number; trend?: boolean }) {
  return (
    <div
      className={cn('grid gap-4', count !== 3 && 'md:grid-cols-2', count === 3 ? 'md:grid-cols-3' : 'lg:grid-cols-4')}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1 sm:pb-1">
            <Skeleton className="my-0.5 h-4 w-28 rounded-full" />
            <Skeleton className="size-4 shrink-0" />
          </CardHeader>
          <CardContent>
            <Skeleton className="my-1 h-6 w-16" />
            <Skeleton className="my-0.5 h-3 w-40 max-w-full rounded-full" />
            {/* the twelve-month dots of the first figure on /reports */}
            {trend && i === 0 && <Skeleton className="mt-3 h-16 w-32" />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** A chart card: title, description, then horizontal bars (the charts are bar charts, 32 px a row) */
export function ChartCardSkeleton({ bars = 7, className }: { bars?: number; className?: string }) {
  const widths = ['w-11/12', 'w-3/4', 'w-1/2', 'w-2/3', 'w-1/3', 'w-5/6', 'w-1/4', 'w-3/5'];
  return (
    <Card className={className}>
      <CardTitleSkeleton title="w-48" />
      <CardContent>
        <div className="space-y-2 pb-6">
          {Array.from({ length: bars }).map((_, i) => (
            <div key={i} className="flex h-6 items-center gap-3">
              <Skeleton className="h-3 w-24 shrink-0 rounded-full" />
              <Skeleton className={cn('h-5', widths[i % widths.length])} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

/** A section card's h2 header (text-xl), description, and optionally filter pills and a search field */
export function SectionHeaderSkeleton({
  pills = 0,
  search = false,
  title = 'w-80',
}: {
  pills?: number;
  search?: boolean;
  title?: string;
}) {
  return (
    <CardHeader className="space-y-3">
      <div className="space-y-2">
        <Skeleton className={cn('my-1 h-5 max-w-full', title)} />
        <Skeleton className="my-0.5 h-4 w-full max-w-lg rounded-full" />
      </div>
      {(pills > 0 || search) && (
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <div className="flex flex-wrap gap-2 md:mr-auto">
            {Array.from({ length: pills }).map((_, i) => (
              <Skeleton key={i} className={cn('h-10', ['w-20', 'w-56', 'w-32'][i % 3])} />
            ))}
          </div>
          {search && (
            <div className="w-full space-y-1 md:w-72">
              <LabelSkeleton className="w-20" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}
        </div>
      )}
    </CardHeader>
  );
}

/** A bare list of document rows (icon, name and size, status badge, action), for a list inside an existing card */
export function DocumentRowsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 rounded-md border p-3">
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="space-y-1">
              <Skeleton className={cn('h-4 rounded-full', CELL_WIDTHS[(i + 5) % CELL_WIDTHS.length], 'min-w-24')} />
              <Skeleton className="h-3 w-16 rounded-full" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="hidden h-5 w-16 rounded-sm sm:block" />
            <Skeleton className="size-8 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Under « Où en est le dossier »: one line for the holder and one for the last action; on a phone, one fact per line */
export function StatusStripBodySkeleton() {
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Skeleton variant="text" className="w-3/4 max-sm:h-5" />
        {['w-40', 'w-36', 'w-24', 'w-52'].map(width => (
          <Skeleton key={width} variant="text" className={cn('h-5 sm:hidden', width)} />
        ))}
      </div>
      <div className="space-y-1">
        <Skeleton variant="text" className="w-full max-sm:h-5 sm:w-1/2" />
        <Skeleton variant="text" className="h-5 w-3/4 sm:hidden" />
        <Skeleton variant="text" className="h-5 w-40 sm:hidden" />
      </div>
    </div>
  );
}
