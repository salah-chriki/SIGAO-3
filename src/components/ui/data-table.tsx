'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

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
  /** Initial sort. The table sorts itself; listen with `onSortChange` to keep it in the URL. */
  defaultSort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** Shown in place of the rows when there are none. */
  emptyState?: React.ReactNode;
  /** Highlights a row (e.g. overdue) with more than colour: also pass a status badge in a cell. */
  rowClassName?: (row: T) => string | undefined;
  className?: string;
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
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState<SortState | undefined>(defaultSort);
  const headerColumnId = rowHeaderColumnId ?? columns[0]?.id;

  const sortedRows = React.useMemo(() => {
    if (!sort) return rows;
    const column = columns.find(c => c.id === sort.columnId);
    if (!column?.sortValue) return rows;
    const factor = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => factor * compare(column.sortValue!(a), column.sortValue!(b)));
  }, [rows, columns, sort]);

  const toggleSort = (columnId: string) => {
    const next: SortState =
      sort?.columnId === columnId
        ? { columnId, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
        : { columnId, direction: 'asc' };
    setSort(next);
    onSortChange?.(next);
  };

  return (
    <div className={cn('rounded-md border', className)}>
      <Table>
        <caption className={cn(showCaption ? 'p-3 text-left text-sm text-muted-foreground' : 'sr-only')}>
          {caption}
        </caption>
        <TableHeader className="bg-muted/60">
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
                      <SortIcon className={cn('h-4 w-4', !isSorted && 'opacity-60')} aria-hidden="true" />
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
            sortedRows.map(row => (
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
  );
}
