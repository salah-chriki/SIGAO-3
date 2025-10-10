'use client';

import { withAuth } from '@/hooks/withAuth';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Network, Download } from 'lucide-react';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectStore } from '@/stores/project-store';
import { useEffect, useMemo, useState } from 'react';
import type { Direction, Division, ProjectStage } from '@/lib/types';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { ArrowUpDown, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { exportToCSV, exportToExcel } from '@/lib/export-utils';

type SortConfig = {
    key: string | null;
    direction: 'asc' | 'desc';
};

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

function SmProcessOverviewPage() {
    const { user } = useAuthStore();
    const { directions, fetchDirections } = useDirectionStore();
    const { divisions, fetchDivisions } = useDivisionStore();
    const { summaryProjects, fetchSummary } = useProjectStore();
    const { toast } = useToast();

    const [selectedDirection, setSelectedDirection] = useState('all');
    const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'direction', direction: 'asc' });

    useEffect(() => {
        fetchDirections();
        fetchDivisions();
        fetchSummary();
    }, [fetchDirections, fetchDivisions, fetchSummary]);

    // Get unique direction IDs from user's project accesses
    const accessibleDirectionIds = user?.projectAccesses
        ?.map(access => access.directionId)
        .filter((id, index, arr) => id && arr.indexOf(id) === index) || [];

    // Get unique division IDs from user's project accesses
    const accessibleDivisionIds = user?.projectAccesses
        ?.map(access => access.divisionId)
        .filter((id, index, arr) => id && arr.indexOf(id) === index) || [];

    // Filter directions and divisions based on user's access
    const accessibleDirections = directions.filter(direction => 
        accessibleDirectionIds.includes(direction.id)
    );

    const accessibleDivisions = divisions.filter(division => 
        accessibleDivisionIds.includes(division.id)
    );

    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
    const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

    // Process data for the table FIRST
    const processedData: DirectionGroup[] = useMemo(() => {
        // Initialize data structure with accessible directions and divisions only
        const data: { [directionId: string]: { [divisionId: string]: { [key in ProjectStage]: number } } } = {};

        accessibleDirections.forEach(dir => {
            data[dir.id] = {};
            accessibleDivisions
                .filter(d => d.directionId === dir.id)
                .forEach(div => {
                    const initialCounts = STAGES.reduce((acc, stage) => ({ ...acc, [stage]: 0 }), {} as { [key in ProjectStage]: number });
                    data[dir.id][div.id] = initialCounts;
                });
        });

        // Populate with project counts for accessible projects only
        summaryProjects.forEach(p => {
            if (p.directionId && p.divisionId && 
                data[p.directionId] && data[p.directionId][p.divisionId]) {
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
                    return { 
                        name: divisionMap.get(divId) || divId, 
                        stageCounts: counts, 
                        totalProjects 
                    };
                });

                const totalProjectsInDirection = divisionData.reduce((sum, div) => sum + div.totalProjects, 0);
                const totalStageCountsInDirection = STAGES.reduce((acc, stage) => {
                    acc[stage] = divisionData.reduce((sum, div) => sum + (div.stageCounts[stage] || 0), 0);
                    return acc;
                }, {} as { [key in ProjectStage]: number });

                return { 
                    name: directionMap.get(dirId) || dirId, 
                    divisions: divisionData, 
                    totalProjects: totalProjectsInDirection, 
                    totalStageCounts: totalStageCountsInDirection 
                };
            });

        // Sort data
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
                } else {
                    aValue = a.totalStageCounts[sortConfig.key as ProjectStage] || 0;
                    bValue = b.totalStageCounts[sortConfig.key as ProjectStage] || 0;
                }

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return groupedData;
    }, [summaryProjects, selectedDirection, sortConfig, accessibleDirections, accessibleDivisions, directionMap, divisionMap]);

    // Format data for export - NOW processedData is available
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

    // Export functions
    const handleExportCSV = () => {
        try {
            exportToCSV(exportData, 'suivi-processus-sm');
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
            exportToExcel(exportData, 'suivi-processus-sm');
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
        <div className="w-full py-6 space-y-6 px-4 sm:px-6 lg:px-8 max-w-full">
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <Network className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Suivi des Processus</CardTitle>
                            <CardDescription>
                                Vue d'ensemble de vos directions et divisions avec accès aux projets.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6">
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
                                        {accessibleDirections.map(d => (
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
                </CardContent>
            </Card>
        </div>
    );
}

export default withAuth(SmProcessOverviewPage, ['SM']);