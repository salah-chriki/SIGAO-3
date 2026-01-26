'use client';

import { useMemo, useState } from 'react';
import type { ProjectStage } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import { hasDirectionalAccess, isUserAuditor } from '@/lib/role-permissions';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, SlidersHorizontal, Download } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { exportToCSV, exportToExcel } from '@/lib/export-utils';
import { useToast } from '@/hooks/use-toast';

type SortConfig = {
    key: string | null;
    direction: 'asc' | 'desc';
};

// New data structure for grouping
type DivisionData = {
    name: string;
    totalProjects: number;
    stageCounts: { [key in ProjectStage]: number };
};

type DirectionGroup = {
    name: string;
    divisions: DivisionData[];
    totalProjects: number;
    totalStageCounts: { [key in ProjectStage]: number };
};

const getCountBadge = (count: number) => {
    if (count === 0) return <span className="text-muted-foreground">-</span>;
    if (count > 5) return <Badge variant="destructive">{count}</Badge>;
    if (count > 2) return <Badge variant="warning">{count}</Badge>;
    return <Badge variant="secondary">{count}</Badge>;
};

export function ProcessOverviewTable() {
    const { user } = useAuthStore();
    const { projects } = useProjectStore();
    const { directions: allDirections } = useDirectionStore();
    const { divisions: allDivisions } = useDivisionStore();
    const { toast } = useToast();

    // Filter directions and divisions if user is Auditor
    const directions = useMemo(() => {
        if (!isUserAuditor(user)) return allDirections;
        return allDirections.filter(d => hasDirectionalAccess(user, d.id));
    }, [allDirections, user]);

    const divisions = useMemo(() => {
        if (!isUserAuditor(user)) return allDivisions;
        return allDivisions.filter(d => hasDirectionalAccess(user, d.directionId, d.id));
    }, [allDivisions, user]);

    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    const [selectedDirection, setSelectedDirection] = useState('all');
    const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'direction', direction: 'asc' });

    const processedData: DirectionGroup[] = useMemo(() => {
        const data: { [directionId: string]: { [divisionId: string]: { [key in ProjectStage]: number } } } = {};

        // Initialize with all directions and divisions
        directions.forEach(dir => {
            data[dir.id] = {};
            divisions.filter(d => d.directionId === dir.id).forEach(div => {
                const initialCounts = STAGES.reduce((acc, stage) => ({ ...acc, [stage]: 0 }), {} as { [key in ProjectStage]: number });
                data[dir.id][div.id] = initialCounts;
            });
        });

        // Populate with project counts
        projects.forEach(p => {
            if (p.directionId && p.divisionId && data[p.directionId] && data[p.directionId][p.divisionId]) {
                if (data[p.directionId][p.divisionId][p.stage] !== undefined) {
                    data[p.directionId][p.divisionId][p.stage]++;
                }
            }
        });

        // Group data for rendering
        let groupedData: DirectionGroup[] = Object.entries(data)
            .filter(([dirId]) => selectedDirection === 'all' || selectedDirection === dirId)
            .map(([dirId, divisionsData]) => {
                const divisionData: DivisionData[] = Object.entries(divisionsData).map(([divId, counts]) => {
                    const totalProjects = Object.values(counts).reduce((sum, count) => sum + count, 0);
                    return { name: divisionMap.get(divId) || divId, stageCounts: counts, totalProjects };
                });

                const totalProjectsInDirection = divisionData.reduce((sum, div) => sum + div.totalProjects, 0);
                const totalStageCountsInDirection = STAGES.reduce((acc, stage) => {
                    acc[stage] = divisionData.reduce((sum, div) => sum + (div.stageCounts[stage] || 0), 0);
                    return acc;
                }, {} as { [key in ProjectStage]: number });

                return { name: directionMap.get(dirId) || dirId, divisions: divisionData, totalProjects: totalProjectsInDirection, totalStageCounts: totalStageCountsInDirection };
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

        return groupedData.filter(group => group.divisions.length > 0 || group.totalProjects > 0);
    }, [projects, selectedDirection, sortConfig, directions, divisions, directionMap, divisionMap]);

    // Format data for export
    const exportData = useMemo(() => {
        const data: any[] = [];

        processedData.forEach(group => {
            group.divisions.forEach(division => {
                const row: any = {
                    'Direction': group.name,
                    'Division': division.name,
                    'Total Projets': division.totalProjects
                };

                STAGES.forEach(stage => {
                    row[STAGE_DISPLAY_NAMES[stage]] = division.stageCounts[stage] || 0;
                });

                data.push(row);
            });
        });

        return data;
    }, [processedData]); // Only depend on processedData

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    // Export functions
    const handleExportCSV = () => {
        try {
            exportToCSV(exportData, 'suivi-processus');
            toast({
                title: "Export réussi",
                description: "Les données ont été exportées au format CSV.",
            });
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Erreur d'export",
                description: "Impossible d'exporter les données au format CSV.",
            });
        }
    };

    const handleExportExcel = () => {
        try {
            exportToExcel(exportData, 'suivi-processus');
            toast({
                title: "Export réussi",
                description: "Les données ont été exportées au format Excel.",
            });
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Erreur d'export",
                description: "Impossible d'exporter les données au format Excel.",
            });
        }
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
                                {directions.map(d => (
                                    <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={handleExportCSV}>
                        <Download className="h-4 w-4 mr-2" />
                        Export CSV
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleExportExcel}>
                        <Download className="h-4 w-4 mr-2" />
                        Export Excel
                    </Button>
                </div>
            </div>

            <div className="border rounded-lg">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <SortableHeader sortKey="direction">Direction</SortableHeader>
                            <TableHead>Division</TableHead>
                            <SortableHeader sortKey="totalProjects">Projets</SortableHeader>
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