'use client';

import { useMemo, useState } from 'react';
import type { ProjectStage } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, SlidersHorizontal } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';

type SortConfig = {
    key: string | null;
    direction: 'asc' | 'desc';
};

// New data structure for grouping
type DivisionData = {
    name: string;
    totalProjects: number;
    stageCounts: { [key in ProjectStage]?: number };
};

type DirectionGroup = {
    name: string;
    divisions: DivisionData[];
    totalProjects: number;
    totalStageCounts: { [key in ProjectStage]?: number };
};

const getCountBadge = (count: number) => {
    if (count === 0) return <span className="text-muted-foreground">-</span>;
    if (count > 5) return <Badge variant="destructive">{count}</Badge>;
    if (count > 2) return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">{count}</Badge>;
    return <Badge variant="secondary">{count}</Badge>;
};

export function ProcessOverviewTable() {
    const { projects } = useProjectStore();
    const { directions } = useDirectionStore();
    const { divisions } = useDivisionStore();

    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const [selectedDirection, setSelectedDirection] = useState('all');
    const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'direction', direction: 'asc' });

    const processedData: DirectionGroup[] = useMemo(() => {
        const data: { [direction: string]: { [division: string]: { [key in ProjectStage]?: number } } } = {};

        // Initialize with all directions and divisions
        directions.forEach(dir => {
            if (dir.id !== 'dir-admin') {
                const dirAbbr = directionMap.get(dir.id) || dir.id;
                data[dirAbbr] = {};
                divisions.filter(d => d.directionId === dir.id).forEach(div => {
                    const divAbbr = divisionMap.get(div.id) || div.id;
                    const initialCounts = STAGES.reduce((acc, stage) => ({ ...acc, [stage]: 0 }), {});
                    data[dirAbbr][divAbbr] = initialCounts;
                });
            }
        });
        
        // Populate with project counts
        projects.forEach(p => {
            const dirAbbr = directionMap.get(p.directionId);
            const divAbbr = divisionMap.get(p.divisionId);
            if (dirAbbr && divAbbr && data[dirAbbr] && data[dirAbbr][divAbbr]) {
                if (data[dirAbbr][divAbbr][p.stage] !== undefined) {
                    data[dirAbbr][divAbbr][p.stage]!++;
                }
            }
        });
        
        // Group data for rendering
        let groupedData: DirectionGroup[] = Object.entries(data)
            .filter(([dirName]) => selectedDirection === 'all' || selectedDirection === dirName)
            .map(([dirName, divisionsData]) => {
                const divisionData: DivisionData[] = Object.entries(divisionsData).map(([divName, counts]) => {
                    const totalProjects = Object.values(counts).reduce((sum, count) => sum + count, 0);
                    return { name: divName, stageCounts: counts, totalProjects };
                });

                const totalProjectsInDirection = divisionData.reduce((sum, div) => sum + div.totalProjects, 0);
                const totalStageCountsInDirection = STAGES.reduce((acc, stage) => {
                    (acc as any)[stage] = divisionData.reduce((sum, div) => sum + (div.stageCounts[stage] || 0), 0);
                    return acc;
                }, {} as { [key in ProjectStage]?: number });

                return { name: dirName, divisions: divisionData, totalProjects: totalProjectsInDirection, totalStageCounts: totalStageCountsInDirection };
            });

        if (sortConfig.key) {
            groupedData.sort((a, b) => {
                let aValue: string | number;
                let bValue: string | number;

                if (sortConfig.key === 'direction') {
                    aValue = a.name;
                    bValue = b.name;
                } else if (sortConfig.key === 'totalProjects') {
                    aValue = a.totalProjects;
                    bValue = b.totalProjects;
                }
                else {
                    aValue = a.totalStageCounts[sortConfig.key as ProjectStage] || 0;
                    bValue = b.totalStageCounts[sortConfig.key as ProjectStage] || 0;
                }

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        
        return groupedData;
    }, [projects, selectedDirection, sortConfig, directions, divisions, directionMap, divisionMap]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const SortableHeader = ({ sortKey, children, className }: { sortKey: string; children: React.ReactNode; className?: string }) => (
        <TableHead className={cn("cursor-pointer whitespace-nowrap", className)} onClick={() => requestSort(sortKey)}>
            <div className="flex items-center gap-2">
                {children}
                {sortConfig.key === sortKey && <ArrowUpDown className="h-4 w-4" />}
            </div>
        </TableHead>
    );

    return (
        <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-4 justify-between items-center p-4 border rounded-lg bg-muted/50">
                <div className="flex items-center gap-4">
                    <SlidersHorizontal className="w-5 h-5" />
                    <div className="flex items-center gap-2">
                        <Label htmlFor="direction-filter">Direction</Label>
                        <Select value={selectedDirection} onValueChange={setSelectedDirection}>
                            <SelectTrigger id="direction-filter" className="w-[280px]">
                                <SelectValue placeholder="Filtrer par direction..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Toutes les directions</SelectItem>
                                {directions.filter(d => d.id !== 'dir-admin').map(d => (
                                    <SelectItem key={d.id} value={d.abbreviation}>{d.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
            </div>

            <div className="border rounded-lg">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <SortableHeader sortKey="direction">Direction</SortableHeader>
                            <TableHead>Division</TableHead>
                            <SortableHeader sortKey="totalProjects">NBR Projet</SortableHeader>
                            {STAGES.map(stage => (
                                <SortableHeader key={stage} sortKey={stage}>{STAGE_DISPLAY_NAMES[stage]}</SortableHeader>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {processedData.length > 0 ? processedData.map((group) => (
                            group.divisions.map((division, divIndex) => (
                                <TableRow key={`${group.name}-${division.name}`}>
                                    {divIndex === 0 && (
                                        <TableCell rowSpan={group.divisions.length} className="font-bold align-middle bg-muted/50">
                                            {group.name}
                                        </TableCell>
                                    )}
                                    <TableCell>{division.name}</TableCell>
                                    <TableCell className="font-medium text-center">{division.totalProjects}</TableCell>
                                    {STAGES.map(stage => (
                                        <TableCell key={stage} className="text-center">
                                            {getCountBadge(division.stageCounts[stage] || 0)}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        )) : (
                            <TableRow>
                                <TableCell colSpan={STAGES.length + 3} className="h-24 text-center">
                                    Aucune donnée à afficher.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
