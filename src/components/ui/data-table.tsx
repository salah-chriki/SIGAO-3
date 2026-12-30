'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Pagination } from '@/components/shared/pagination';
import { PAGE_SIZE_OPTIONS, clampPage, pageCount, pageRange, paginate } from '@/lib/pagination';
import { useSearchParams } from 'next/navigation';
import { writeUrlParams } from '@/hooks/use-url-param';

export interface DataTableColumn<T> {
  id: string;
  header: React.ReactNode;
  /** Plain-text column name for the sort button's label, when `header` is not a string. */
  headerLabel?: string;
  cell: (row: T) => React.ReactNode;
  /** Makes the column sortable. Return a string, number or date. */
  sortValue?: (row: T) => string | number | Date | null | undefined;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

export type SortDirection = 'asc' | 'desc';
export interface SortState {
  columnId: string;
  direction: SortDirection;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Describes the table for screen readers (WCAG 1.3.1). Visually hidden unless `showCaption`. */
  caption: string;
  showCaption?: boolean;
  /** The column whose cell names the row (rendered as a row header). Defaults to the first column. */
  rowHeaderColumnId?: string;
  /** Initial sort. The table sorts itself; `urlPrefix` keeps the sort in the URL. */
  defaultSort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** Shown in place of the rows when there are none. */
  emptyState?: React.ReactNode;
  /** Highlights a row (e.g. overdue) with more than colour: also pass a status badge in a cell. */
  rowClassName?: (row: T) => string | undefined;
  className?: string;
  /**
   * Pages the rows (after sorting, so a sort applies to the whole list) with the shared Pagination footer.
   * The initial page size; the user can change it. Omit to show every row.
   */
  pageSize?: number;
  /**
   * Keeps the sort, page and page size in the URL (?tri=, ?page=, ?pageSize=), so a refresh, a shared link and Back show
   * the same rows. The prefix ('' for the page's main table) tells apart the tables of one page.
   */
  urlPrefix?: string;
  /** Notified when the page or page size changes. */
  onPageChange?: (page: number, pageSize: number) => void;
  /**
   * Below the `md` breakpoint, show each row as a card instead of a table that would scroll sideways. Same rows,
   * same order and pages; the list is labelled with the caption.
   */
  renderCard?: (row: T) => React.ReactNode;
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

function compare(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1; // empty values last
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'fr', { numeric: true, sensitivity: 'base' });
}

/**
 * A data table with keyboard-operable sorting (a button in each sortable header, `aria-sort` on the header), a
 * caption, a row header and an empty state. Body text is 14px: no `text-xs` in data cells.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  caption,
  showCaption = false,
  rowHeaderColumnId,
  defaultSort,
  onSortChange,
  emptyState,
  rowClassName,
  className,
  pageSize: initialPageSize,
  onPageChange,
  renderCard,
  urlPrefix,
}: DataTableProps<T>) {
  const [localSort, setLocalSort] = React.useState<SortState | undefined>(defaultSort);
  const [localPage, setLocalPage] = React.useState({ page: 1, pageSize: initialPageSize ?? 0 });
  const params = useSearchParams();
  const inUrl = urlPrefix !== undefined;
  const named = (name: string) => `${urlPrefix ?? ''}${name}`;
  let sort = localSort;
  let { page, pageSize } = localPage;
  if (inUrl) {
    const raw = params?.get(named('tri')) ?? '';
    const columnId = raw.replace(/^-/, '');
    const known = columns.some(c => c.id === columnId && c.sortValue);
    sort = known ? { columnId, direction: raw.startsWith('-') ? 'desc' : 'asc' } : defaultSort;
    page = Math.max(1, Number.parseInt(params?.get(named('page')) ?? '', 10) || 1);
    const size = Number.parseInt(params?.get(named('pageSize')) ?? '', 10);
    pageSize = (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : (initialPageSize ?? 0);
  }
  const [announcement, setAnnouncement] = React.useState('');
  const regionRef = React.useRef<HTMLDivElement>(null);
  const paged = !!initialPageSize;
  const headerColumnId = rowHeaderColumnId ?? columns[0]?.id;

  const sortedBy = sort?.columnId;
  const descending = sort?.direction === 'desc';
  const sortedRows = React.useMemo(() => {
    const column = columns.find(c => c.id === sortedBy);
    if (!column?.sortValue) return rows;
    const factor = descending ? -1 : 1;
    return [...rows].sort((a, b) => factor * compare(column.sortValue!(a), column.sortValue!(b)));
  }, [rows, columns, sortedBy, descending]);

  // A filter or a new list can leave the current page past the end: stay on the last page that exists
  const currentPage = paged ? clampPage(page, sortedRows.length, pageSize) : 1;
  const visibleRows = paged ? paginate(sortedRows, currentPage, pageSize) : sortedRows;

  const goTo = (nextPage: number, nextSize = pageSize) => {
    if (inUrl)
      writeUrlParams({
        [named('page')]: nextPage > 1 ? String(nextPage) : null,
        [named('pageSize')]: nextSize !== initialPageSize ? String(nextSize) : null,
      });
    else setLocalPage({ page: nextPage, pageSize: nextSize });
    onPageChange?.(nextPage, nextSize);
    const { from, to } = pageRange(nextPage, nextSize, sortedRows.length);
    setAnnouncement(
      `Page ${nextPage} sur ${pageCount(sortedRows.length, nextSize)}, lignes ${from} à ${to} sur ${sortedRows.length}.`
    );
    // Keep keyboard and screen-reader users at the top of the new rows instead of on a pager button
    regionRef.current?.focus({ preventScroll: true });
    regionRef.current?.scrollIntoView({ block: 'nearest' });
  };

  const toggleSort = (columnId: string) => {
    const next: SortState =
      sort?.columnId === columnId
        ? { columnId, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
        : { columnId, direction: 'asc' };
    // a new order starts from its first rows
    if (inUrl)
      writeUrlParams({
        [named('tri')]: `${next.direction === 'desc' ? '-' : ''}${columnId}`,
        [named('page')]: null,
      });
    else setLocalSort(next);
    onSortChange?.(next);
    if (!inUrl && paged && page !== 1) goTo(1);
  };

  return (
    <div className={className}>
      <div
        ref={regionRef}
        tabIndex={paged ? -1 : undefined}
        className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {renderCard && (
          <ul aria-label={caption} className="space-y-3 md:hidden">
            {visibleRows.length === 0 ? (
              <li className="rounded-md border py-10 text-center text-muted-foreground">
                {emptyState ?? 'Aucun élément à afficher.'}
              </li>
            ) : (
              visibleRows.map(row => (
                <li key={getRowId(row)} className={cn('rounded-md border p-4 text-sm', rowClassName?.(row))}>
                  {renderCard(row)}
                </li>
              ))
            )}
          </ul>
        )}
        <div className={cn('rounded-md border', renderCard && 'hidden md:block')}>
          <Table>
            <caption className={cn(showCaption ? 'p-3 text-left text-sm text-muted-foreground' : 'sr-only')}>
              {caption}
            </caption>
            <TableHeader className="bg-muted-subtle">
              <TableRow>
                {columns.map(column => {
                  const isSorted = sort?.columnId === column.id;
                  const ariaSort = isSorted ? (sort!.direction === 'asc' ? 'ascending' : 'descending') : undefined;
                  const label = column.headerLabel ?? (typeof column.header === 'string' ? column.header : column.id);
                  const SortIcon = !isSorted ? ArrowUpDown : sort!.direction === 'asc' ? ArrowUp : ArrowDown;
                  return (
                    <TableHead
                      key={column.id}
                      scope="col"
                      aria-sort={column.sortValue ? (ariaSort ?? 'none') : undefined}
                      className={cn('text-foreground', alignClass[column.align ?? 'left'], column.className)}
                    >
                      {column.sortValue ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.id)}
                          className={cn(
                            '-mx-2 inline-flex items-center gap-1 rounded-sm px-2 py-1 font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            column.align === 'right' && 'flex-row-reverse'
                          )}
                          aria-label={`Trier par ${label}`}
                        >
                          {column.header}
                          <SortIcon
                            className={cn('h-4 w-4', !isSorted && 'text-muted-foreground')}
                            aria-hidden="true"
                          />
                        </button>
                      ) : (
                        column.header
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                    {emptyState ?? 'Aucun élément à afficher.'}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map(row => (
                  <TableRow key={getRowId(row)} className={rowClassName?.(row)}>
                    {columns.map(column => {
                      const cellClass = cn('text-sm', alignClass[column.align ?? 'left'], column.className);
                      return column.id === headerColumnId ? (
                        <th key={column.id} scope="row" className={cn('p-4 align-middle font-medium', cellClass)}>
                          {column.cell(row)}
                        </th>
                      ) : (
                        <TableCell key={column.id} className={cellClass}>
                          {column.cell(row)}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      {paged && (
        <>
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            total={sortedRows.length}
            onPageChange={p => goTo(p)}
            onPageSizeChange={size => goTo(1, size)}
          />
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
        </>
      )}
    </div>
  );
}
