'use client';

import {
  EMPTY_CELL,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import type { Lot } from '@/models/project';
import { DossierSection } from './dossier-section';
import { formatMAD, formatAmount } from '@/lib/format-amount';

interface LotsListProps {
  lots: Lot[];
  title?: string;
  defaultCollapsed?: boolean;
}

/**
 * Reusable component to display a list of lots in a DAO
 * Shows lot number, title, description, and budget in a table format
 */
export function LotsList({ lots, title, defaultCollapsed = false }: LotsListProps) {
  const { visible, remaining, more } = useShowMore(lots ?? [], 10);
  if (!lots || lots.length === 0) {
    return null;
  }

  const totalBudget = lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
  const count = lots.length === 1 ? 'Lot unique' : `${lots.length} lots`;

  return (
    <DossierSection
      title={title ?? 'Lots'}
      meta={
        <>
          {count} · <span className="font-medium text-foreground tabular-nums">{formatMAD(totalBudget)}</span>
        </>
      }
      defaultOpen={!defaultCollapsed}
    >
      {/* The same frame as the other DAO tables (rounded-md border on the scroll container itself, so a wide table
          scrolls inside its border on a phone) */}
      <Table containerClassName="rounded-md border" scrollLabel={title ?? 'Lots'}>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">N°</TableHead>
            <TableHead>Titre</TableHead>
            {/* the description is the longest and least read column: from md, so a phone keeps title and budget */}
            <TableHead className="hidden md:table-cell">Description</TableHead>
            <TableHead numeric>Budget estimé (MAD)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map(lot => (
            <TableRow key={lot.id || lot.lotNumber}>
              <TableCell className="font-medium tabular-nums">{lot.lotNumber}</TableCell>
              <TableCell className="min-w-40 font-medium">{lot.title}</TableCell>
              <TableCell className="hidden min-w-48 text-muted-foreground md:table-cell">
                {lot.description ? (
                  <span className="line-clamp-3" title={lot.description}>
                    {lot.description}
                  </span>
                ) : (
                  EMPTY_CELL
                )}
              </TableCell>
              <TableCell numeric className="font-semibold">
                {formatAmount(lot.estimatedBudget)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        {lots.length > 1 && (
          <TableFooter>
            <TableRow className="hover:bg-transparent">
              {/* spans the columns shown: three from md, two below (the description is hidden there) */}
              <TableCell colSpan={2} className="text-right md:hidden">
                Total estimé
              </TableCell>
              <TableCell colSpan={3} className="hidden text-right md:table-cell">
                Total estimé
              </TableCell>
              <TableCell numeric className="font-semibold">
                {formatAmount(totalBudget)}
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
      <ShowMoreButton remaining={remaining} onClick={more} label="lots" />
    </DossierSection>
  );
}
