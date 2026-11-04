'use client';

import * as React from 'react';

import { cn } from '@/lib/utils';

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  /**
   * Classes for the scroll container around the table, e.g. `max-h-[520px]` to scroll long lists inside the page.
   * The container scrolls both ways, so wide tables never get their right-hand columns cut off. Use it instead of
   * wrapping a table in ScrollArea (which only scrolls vertically and hides the overflow).
   */
  containerClassName?: string;
  /**
   * Names the scroll container for screen readers and makes it focusable, so keyboard users can scroll it
   * (WCAG 2.1.1). Set it whenever `containerClassName` limits the height.
   */
  scrollLabel?: string;
  /**
   * Grow the table down to the bottom of the window, keeping whatever follows it (pagination) visible, and scroll
   * inside only when the rows don't fit. Measured from the page, so it works whatever sits above the table.
   * Pair it with the `table-fit-screen` class, the CSS fallback used before the first measurement.
   */
  fitScreen?: boolean;
}

/** Never shorter than this, so the table stays usable on small screens and at 200 % zoom (WCAG 1.4.10). */
const MIN_FIT_HEIGHT = 384;

/**
 * Height of what follows `el` down the page (pagination, card and page padding), which must stay on screen.
 * Adds up the following siblings and bottom paddings of each ancestor rather than reading the document height,
 * so the empty space of a `min-h-screen` layout is not mistaken for content.
 */
function spaceBelow(el: HTMLElement): number {
  let total = 0;
  let node: HTMLElement = el;
  while (node.parentElement && node !== document.body) {
    const parent = node.parentElement;
    const parentStyle = getComputedStyle(parent);
    const isFlexOrGrid = /flex|grid/.test(parentStyle.display);
    for (
      let sib = node.nextElementSibling as HTMLElement | null;
      sib;
      sib = sib.nextElementSibling as HTMLElement | null
    ) {
      const style = getComputedStyle(sib);
      if (style.display === 'none' || style.position === 'fixed' || style.position === 'absolute') continue;
      total += sib.getBoundingClientRect().height + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
      if (isFlexOrGrid) total += parseFloat(parentStyle.rowGap) || 0;
    }
    total += parseFloat(parentStyle.paddingBottom) + parseFloat(parentStyle.borderBottomWidth);
    node = parent;
  }
  return total;
}

function useFitScreen(ref: React.RefObject<HTMLDivElement | null>, enabled: boolean) {
  const fit = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const available = Math.floor(window.innerHeight - top - spaceBelow(el));
    el.style.maxHeight = `${Math.max(MIN_FIT_HEIGHT, available)}px`;
  }, [ref]);

  // After every render: rows, filters or messages above the table may have changed its position
  React.useLayoutEffect(() => {
    if (enabled) fit();
  });

  React.useEffect(() => {
    if (!enabled) return;
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [enabled, fit]);
}

const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, containerClassName, scrollLabel, fitScreen = false, ...props }, ref) => {
    const containerRef = React.useRef<HTMLDivElement>(null);
    useFitScreen(containerRef, fitScreen);
    return (
      <div
        ref={containerRef}
        className={cn('scrollbar-themed relative w-full overflow-auto', containerClassName)}
        {...(scrollLabel ? { role: 'region', 'aria-label': scrollLabel, tabIndex: 0 } : {})}
      >
        <table ref={ref} className={cn('w-full caption-bottom text-sm', className)} {...props} />
      </div>
    );
  }
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => <thead ref={ref} className={cn('[&_tr]:border-b', className)} {...props} />
);
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tbody ref={ref} className={cn('[&_tr:last-child]:border-0', className)} {...props} />
  )
);
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(
  ({ className, ...props }, ref) => (
    <tfoot ref={ref} className={cn('border-t bg-muted/50 font-medium [&>tr]:last:border-b-0', className)} {...props} />
  )
);
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn('border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted', className)}
      {...props}
    />
  )
);
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <th
      ref={ref}
      className={cn(
        // Headers may wrap onto two lines so long French labels don't force the table wider than the screen
        'h-11 px-3 py-2 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0',
        className
      )}
      {...props}
    />
  )
);
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<HTMLTableCellElement, React.TdHTMLAttributes<HTMLTableCellElement>>(
  ({ className, ...props }, ref) => (
    <td ref={ref} className={cn('px-3 py-3 align-middle [&:has([role=checkbox])]:pr-0', className)} {...props} />
  )
);
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<HTMLTableCaptionElement, React.HTMLAttributes<HTMLTableCaptionElement>>(
  ({ className, ...props }, ref) => (
    <caption ref={ref} className={cn('mt-4 text-sm text-muted-foreground', className)} {...props} />
  )
);
TableCaption.displayName = 'TableCaption';

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
