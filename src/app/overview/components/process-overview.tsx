'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectStore } from '@/stores/project-store';
import type { Direction, ProjectStage } from '@/lib/types';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { Card, CardContent } from '@/components/ui/card';
import { ProcessTableSkeleton } from '@/components/ui/loading-skeletons';
import { LoadError } from '@/components/shared/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Download, ArrowUpDown, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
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

type ProcessOverviewProps = {
  description: string;
  exportFileName: string;
};

// A count is not a status: no red for "many drafts". Neutral, fixed-width digits so columns line up.
const getCountBadge = (count: number) => {
  if (count === 0) return <span className="text-muted-foreground">—</span>;
  return <Badge variant="secondary">{count}</Badge>;
};

export function ProcessOverview({ description, exportFileName }: ProcessOverviewProps) {
  const { user } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { summaryProjects, fetchSummary, _summaryHydrated, _summaryError } = useProjectStore();
  const { toast } = useToast();

  const [selectedDirection, setSelectedDirection] = useState('all');
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'direction', direction: 'asc' });

  useEffect(() => {
    if (!_summaryHydrated) {
      fetchSummary();
    }
  }, [fetchSummary, _summaryHydrated]);

  const availableDirections = useMemo(() => {
    return directions.filter(d => d.id !== 'dir-admin');
  }, [directions]);

  const availableDivisions = useMemo(() => {
    return divisions;
  }, [divisions]);

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const processedData: DirectionGroup[] = useMemo(() => {
    const data: { [directionId: string]: { [divisionId: string]: { [key in ProjectStage]: number } } } = {};

    availableDirections.forEach(dir => {
      data[dir.id] = {};
      availableDivisions
        .filter(d => d.directionId === dir.id)
        .forEach(div => {
          const initialCounts = STAGES.reduce(
            (acc, stage) => ({ ...acc, [stage]: 0 }),
            {} as { [key in ProjectStage]: number }
          );
          data[dir.id][div.id] = initialCounts;
        });
    });

    summaryProjects.forEach(project => {
      if (
        project.directionId &&
        project.divisionId &&
        data[project.directionId] &&
        data[project.directionId][project.divisionId]
      ) {
        if (data[project.directionId][project.divisionId][project.stage] !== undefined) {
          data[project.directionId][project.divisionId][project.stage]++;
        }
      }
    });

    const groupedData: DirectionGroup[] = Object.entries(data)
      .filter(([dirId]) => selectedDirection === 'all' || selectedDirection === dirId)
      .map(([dirId, divisionsData]) => {
        const divisionData: DivisionData[] = Object.entries(divisionsData).map(([divId, counts]) => {
          const totalProjects = Object.values(counts).reduce((sum, count) => sum + count, 0);
          return {
            name: divisionMap.get(divId) || divId,
            stageCounts: counts,
            totalProjects,
          };
        });

        const totalProjectsInDirection = divisionData.reduce((sum, division) => sum + division.totalProjects, 0);
        const totalStageCountsInDirection = STAGES.reduce(
          (acc, stage) => {
            acc[stage] = divisionData.reduce((sum, division) => sum + (division.stageCounts[stage] || 0), 0);
            return acc;
          },
          {} as { [key in ProjectStage]: number }
        );

        return {
          name: directionMap.get(dirId) || dirId,
          divisions: divisionData,
          totalProjects: totalProjectsInDirection,
          totalStageCounts: totalStageCountsInDirection,
        };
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
  }, [
    summaryProjects,
    selectedDirection,
    sortConfig,
    availableDirections,
    availableDivisions,
    directionMap,
    divisionMap,
  ]);

  const exportData = useMemo(() => {
    const data: any[] = [];

    processedData.forEach(group => {
      group.divisions.forEach(division => {
        const row: any = {
          Direction: group.name,
          Division: division.name,
          'Total projets': division.totalProjects,
        };

        STAGES.forEach(stage => {
          row[STAGE_DISPLAY_NAMES[stage]] = division.stageCounts[stage] || 0;
        });

        data.push(row);
      });
    });

    return data;
  }, [processedData]);

  const handleExportCSV = () => {
    try {
      exportToCSV(exportData, exportFileName);
      toast({
        title: 'Export réussi',
        description: 'Les données ont été exportées au format CSV.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: "Erreur d’export",
        description: "Impossible d’exporter les données au format CSV.",
      });
    }
  };

  const handleExportExcel = () => {
    try {
      exportToExcel(exportData, exportFileName);
      toast({
        title: 'Export réussi',
        description: 'Les données ont été exportées au format Excel.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: "Erreur d’export",
        description: "Impossible d’exporter les données au format Excel.",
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

  const SortableHeader = ({
    sortKey,
    children,
    className,
  }: {
    sortKey: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <TableHead className={cn('cursor-pointer whitespace-nowrap', className)} onClick={() => requestSort(sortKey)}>
      <div className="flex items-center gap-2">
        {children}
        {sortConfig.key === sortKey && <ArrowUpDown className="h-4 w-4" />}
      </div>
    </TableHead>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Suivi des processus" description={description} />
      <Card>
        <CardContent className="space-y-6 pt-4 sm:pt-6">
          <div className="flex flex-col md:flex-row gap-4 justify-between items-center p-4 border rounded-lg bg-muted-subtle">
            <div className="flex w-full min-w-0 items-center gap-4 md:w-auto">
              <SlidersHorizontal className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select value={selectedDirection} onValueChange={setSelectedDirection}>
                  <SelectTrigger id="direction-filter" className="w-full md:w-72">
                    <SelectValue placeholder="Filtrer par direction…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {availableDirections.map((direction: Direction) => (
                      <SelectItem key={direction.id} value={direction.id}>
                        {direction.abbreviation}
                      </SelectItem>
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

          {/* Until the summary answers every count would read 0: rows of placeholders instead, then the table */}
          {_summaryError && !_summaryHydrated ? (
            <LoadError title="Le suivi des processus n’a pas pu être chargé" onRetry={() => fetchSummary()} />
          ) : !_summaryHydrated ? (
            <ProcessTableSkeleton />
          ) : (
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableHeader sortKey="direction">Direction</SortableHeader>
                  <TableHead>Division</TableHead>
                  <SortableHeader sortKey="totalProjects">Projets</SortableHeader>
                  {STAGES.map(stage => (
                    <SortableHeader key={stage} sortKey={stage}>
                      {STAGE_DISPLAY_NAMES[stage]}
                    </SortableHeader>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {processedData.length > 0 ? (
                  processedData.map(group =>
                    group.divisions.map((division, divisionIndex) => (
                      <TableRow key={`${group.name}-${division.name}`}>
                        {divisionIndex === 0 && (
                          <TableCell rowSpan={group.divisions.length} className="font-semibold align-middle bg-muted-subtle">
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
                  )
                ) : (
                  <TableRow>
                    <TableCell colSpan={STAGES.length + 3} className="h-24 text-center">
                      Aucune donnée à afficher.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
