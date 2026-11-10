'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">N°</TableHead>
              <TableHead>Titre</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Budget estimé (MAD)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lots.map(lot => (
              <TableRow key={lot.id || lot.lotNumber}>
                <TableCell className="font-medium">{lot.lotNumber}</TableCell>
                <TableCell className="min-w-48">{lot.title}</TableCell>
                <TableCell className="min-w-48 text-muted-foreground">{lot.description || '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatAmount(lot.estimatedBudget)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          {lots.length > 1 && (
            <tfoot>
              <TableRow className="bg-muted-subtle hover:bg-muted-subtle">
                <TableCell colSpan={3} className="text-right font-medium">
                  Total estimé
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatAmount(totalBudget)}
                </TableCell>
              </TableRow>
            </tfoot>
          )}
        </Table>
      </div>
    </DossierSection>
  );
}
