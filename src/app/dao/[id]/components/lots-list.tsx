'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Lot } from '@/models/project';

interface LotsListProps {
    lots: Lot[];
    title?: string;
}

/**
 * Reusable component to display a list of lots in a DAO
 * Shows lot number, title, description, and budget in a table format
 */
export function LotsList({ lots, title }: LotsListProps) {
    if (!lots || lots.length === 0) {
        return null;
    }

    const displayTitle = title || (lots.length === 1 ? 'Lot unique' : `${lots.length} Lots`);

    return (
        <div className="space-y-3">
            <h4 className="text-sm font-medium text-muted-foreground">
                Lots ({displayTitle})
            </h4>
            <div className="rounded-lg border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-16">N°</TableHead>
                            <TableHead>Titre</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">Budget (MAD)</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {lots.map((lot) => (
                            <TableRow key={lot.id || lot.lotNumber}>
                                <TableCell className="font-medium">{lot.lotNumber}</TableCell>
                                <TableCell>{lot.title}</TableCell>
                                <TableCell className="text-muted-foreground max-w-xs truncate">{lot.description || '-'}</TableCell>
                                <TableCell className="text-right font-semibold">{lot.estimatedBudget?.toLocaleString('fr-FR')}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
