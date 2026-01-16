'use client';

import React from 'react';
import { differenceInDays } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/formatDateTime';
import { getDelayInfo } from '@/lib/timeline-logic';

export interface TimelineItem {
    label: string;
    plannedDate: Date | null;
    originalDate?: Date | null;
    actualDate: Date | null;
}

interface TimelineTableProps {
    items: TimelineItem[];
}

export function TimelineTable({ items }: TimelineTableProps) {
    const getDelayBadge = (plannedDate: Date | null, actualDate: Date | null) => {
        const { type, delay } = getDelayInfo(plannedDate, actualDate);

        switch (type) {
            case 'non_requis':
                return <Badge variant="outline">Non Requis</Badge>;
            case 'completed':
                if (delay === null) return <Badge variant="secondary">Terminé</Badge>;
                if (delay < 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">{`${Math.abs(delay)}j en avance`}</Badge>;
                if (delay === 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">À temps</Badge>;
                if (delay > 0 && delay <= 7) return <Badge className="bg-chart-5/20 text-chart-5 border-chart-5/40">{`${delay}j de retard`}</Badge>;
                return <Badge variant="destructive">{`${delay}j de retard`}</Badge>;
            case 'overdue':
                return <Badge variant="destructive">{`En retard de ${delay} j`}</Badge>;
            case 'pending':
                return <Badge variant="outline">{`Attendu (dans ${delay} j)`}</Badge>;
        }
    };

    return (
        <Table>
            <TableHeader>
                <TableRow className="hover:bg-transparent">
                    <TableHead className="font-semibold">Étape Jalon</TableHead>
                    <TableHead className="font-semibold">Date Estimée</TableHead>
                    <TableHead className="font-semibold">Date Réelle</TableHead>
                    <TableHead className="font-semibold text-right">Respect du délai</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {items.map((item, idx) => (
                    <TableRow key={item.label} className={cn(idx % 2 === 0 ? 'bg-background' : 'bg-muted/30', 'hover:bg-muted/50 transition-colors')}>
                        <TableCell className="font-medium text-sm">{item.label}</TableCell>
                        <TableCell>
                            {item.plannedDate ? (
                                <div className="flex flex-col">
                                    <span className="text-sm">{formatDateTime(item.plannedDate, "d MMMM yyyy")}</span>
                                    {/* {item.originalDate && item.plannedDate.getTime() !== item.originalDate.getTime() && (
                                        <span className="text-xs text-muted-foreground line-through">
                                            {formatDateTime(item.originalDate, "d MMM")}
                                        </span>
                                    )} */}
                                </div>
                            ) : <Badge variant="outline">Non Requis</Badge>}
                        </TableCell>
                        <TableCell className="text-sm">
                            {item.actualDate ? formatDateTime(item.actualDate, "d MMMM yyyy") : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-right">
                            {getDelayBadge(item.plannedDate, item.actualDate)}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}
