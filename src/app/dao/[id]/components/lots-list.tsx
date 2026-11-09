'use client';

import { useState } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import type { Lot } from '@/models/project';
import { ChevronDown, ChevronUp } from 'lucide-react';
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
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  if (!lots || lots.length === 0) {
    return null;
  }

  const displayTitle = title ? `Lots (${title})` : lots.length === 1 ? 'Lot unique' : `Lots (${lots.length})`;
  const totalBudget = lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-medium text-muted-foreground">{displayTitle}</h4>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Afficher la liste' : 'Masquer la liste'}
          >
            {isCollapsed ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {!isCollapsed && (
        <>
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
                    <TableCell>{lot.title}</TableCell>
                    <TableCell className="text-muted-foreground max-w-xs truncate" title={lot.description || undefined}>
                      {lot.description || '—'}
                    </TableCell>
                    <TableCell className="text-right font-semibold">{formatAmount(lot.estimatedBudget)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-end">
            <div className="flex items-center gap-4 bg-primary-subtle rounded-lg px-4 py-3">
              <span className="text-sm font-medium text-muted-foreground">Montant total estimé:</span>
              <span className="text-lg font-semibold text-primary-text">{formatMAD(totalBudget)}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
