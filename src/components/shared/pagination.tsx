'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PAGE_SIZE_OPTIONS, needsPager, pageCount, pageRange } from '@/lib/pagination';

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  /** a page is loading: the buttons wait */
  loading?: boolean;
};

/** The footer of a paged list: "21–40 sur 143", the page size, Précédent / Page 2 sur 8 / Suivant */
export function Pagination({ page, pageSize, total, onPageChange, onPageSizeChange, loading }: PaginationProps) {
  // One id per pager: two lists on a page must not share the page-size label
  const sizeLabelId = `${useId()}-page-size`;
  if (!needsPager(total)) return null;

  const count = pageCount(total, pageSize);
  const { from, to } = pageRange(page, pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-muted-foreground">
      <span>
        {from}–{to} sur {total}
      </span>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span id={sizeLabelId}>Lignes par page</span>
          <Select value={String(pageSize)} onValueChange={value => onPageSizeChange(Number(value))}>
            <SelectTrigger className="h-8 w-[72px]" aria-labelledby={sizeLabelId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map(size => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)}>
            Précédent
          </Button>
          <span>
            Page {page} sur {count}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= count || loading}
            onClick={() => onPageChange(page + 1)}
          >
            Suivant
          </Button>
        </nav>
      </div>
    </div>
  );
}
