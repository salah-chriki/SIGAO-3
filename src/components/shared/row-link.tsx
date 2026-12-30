import type { MouseEvent } from 'react';
import { ChevronRight } from 'lucide-react';
import { TableCell, TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

// The one way a row or a card opens its page: its title is a real link stretched over the whole row, and a chevron says
// so before any hover. One tab stop and one focus ring per row; the row's own controls sit above the link.

/** On the row or card itself: it holds the stretched link, and hovering anywhere on it lights the title and the chevron */
export const ROW_TARGET = 'group row-surface relative cursor-pointer transition-colors hover:bg-card';

/**
 * On the title's link (or button): stretched over the nearest ROW_TARGET. The focus ring is drawn on the stretched area,
 * so it outlines the row.
 */
export const ROW_LINK =
  'block min-h-6 text-left font-medium text-foreground focus-visible:outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring';

/**
 * On a row's own button when it is what the row does (« Aperçu » of a document): the whole row presses it, and the
 * button is the visible sign. No filter while pressed (the button's own darkening): a filter would shrink the pressed
 * area back to the button, and a click elsewhere on the row would be lost.
 */
export const ROW_BUTTON = 'after:absolute after:inset-0 after:rounded-md active:filter-none';

/** On the text inside a ROW_LINK: underlined from anywhere on the row */
export const ROW_LINK_TEXT = 'underline-offset-4 group-hover:text-primary-text group-hover:underline';

/** On anything inside the row that acts on its own (a button, a second link, a tooltip): above the stretched link */
export const ROW_CONTROL = 'relative z-10';

/**
 * The visible sign that a row or card opens something. No pointer events: its slide on hover puts it above the row's
 * stretched link, and a click on the arrow itself would open nothing.
 */
export function RowChevron({ className }: { className?: string }) {
  return (
    <ChevronRight
      className={cn(
        'pointer-events-none size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground motion-reduce:transition-none',
        className
      )}
      aria-hidden="true"
    />
  );
}

/**
 * The chevron's column in a table: last, narrow, and kept at the right edge while a wide table scrolls sideways, so the
 * sign is on screen before any scroll. It has the row's own background, over the cells that pass under it, and
 * continues the focus ring of the row's link, which it covers.
 */
export const ROW_CHEVRON_COLUMN =
  'row-surface-cell sticky right-0 z-10 w-10 px-2' +
  ' group-has-[[data-row-link]:focus-visible]:after:absolute group-has-[[data-row-link]:focus-visible]:after:inset-0 group-has-[[data-row-link]:focus-visible]:after:border-y-2 group-has-[[data-row-link]:focus-visible]:after:border-r-2 group-has-[[data-row-link]:focus-visible]:after:border-ring';

/** The column's cell lies over the row's stretched link: a click on it goes to that link */
function openRow(event: MouseEvent<HTMLTableCellElement>) {
  // a LinkRow has no such link: the click goes up to the row, which opens it
  const link = event.currentTarget.closest('tr')?.querySelector<HTMLElement>('[data-row-link]');
  link?.dispatchEvent(new window.MouseEvent('click', event.nativeEvent));
}

export function RowChevronHead({ className }: { className?: string }) {
  return (
    <TableHead className={cn(ROW_CHEVRON_COLUMN, className)}>
      <span className="sr-only">Ouvrir</span>
    </TableHead>
  );
}

export function RowChevronCell({ className }: { className?: string }) {
  return (
    <TableCell className={cn(ROW_CHEVRON_COLUMN, className)} onClick={openRow}>
      <RowChevron />
    </TableCell>
  );
}
