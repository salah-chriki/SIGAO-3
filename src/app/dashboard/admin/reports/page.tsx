'use client';

import { useMemo, useState, useEffect } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { ArrowUpDown, Clock, ListChecks, Percent, Printer } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { addDays, differenceInDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Project, HistoryEvent } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useDirectionStore } from '@/stores/direction-store';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { TransitionLink } from '@/components/shared/transition-link';
import { withAuth } from '@/hooks/withAuth';
import { Skeleton } from '@/components/ui/skeleton';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { formatDateTime } from '@/lib/formatDateTime';

type Milestone = "Date d'ouverture" | "Date d'achèvement" | "Date d'approbation" | "Date de visa" | "Date de notification d'approbation" | "Date d'enregistrement du marché" | "Date de commencement des travaux";

type MilestoneDelayInfo = {
  projectId: string;
  projectName: string;
  milestone: Milestone;
  plannedDate: Date | null;
  actualDate: Date | null;
  delay: number | null;
};

// Loading skeleton component that follows UI/UX best practices
function MilestoneDelayReportSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-96" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* KPI Cards Skeleton */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-4 rounded-full" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-8 w-16 mb-1" />
                    <Skeleton className="h-3 w-32" />
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Filters Skeleton */}
            <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="grid gap-2 flex-1">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>

            {/* Table Skeleton */}
            <div className="rounded-md border">
              <Table>
                <TableHeader className="bg-muted">
                  <TableRow>
                    {Array.from({ length: 7 }).map((_, i) => (
                      <TableHead key={i} className="p-4">
                        <Skeleton className="h-4 w-20 rounded-full" />
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <TableCell key={j} className="p-4">
                          <Skeleton className="h-4 w-16 rounded-full" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const KpiCard = ({ title, value, icon: Icon, description }: { title: string; value: string | number; icon: React.ElementType; description?: string }) => (
    <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <Icon className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
            <div className="text-2xl font-bold">{value}</div>
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </CardContent>
    </Card>
);


const MILESTONE_ACTION_MAP: Record<Milestone, string | null> = {
    "Date d'ouverture": HISTORY_ACTIONS.BIDDING_CLOSED_OPENING_PLIS,
    "Date d'achèvement": HISTORY_ACTIONS.DEFINITIVE_JUDGEMENT,
    "Date d'approbation": HISTORY_ACTIONS.MARKET_APPROVED_SM,
    "Date de visa": HISTORY_ACTIONS.MARKET_VISA_SM,
    "Date de notification d'approbation": HISTORY_ACTIONS.APPROVAL_NOTIFIED_PROVIDER,
    "Date d'enregistrement du marché": null,
    "Date de commencement des travaux": HISTORY_ACTIONS.SERVICE_ORDER_ISSUED
};

const MILESTONE_ORDER: Milestone[] = [
  "Date d'ouverture",
  "Date d'achèvement",
  "Date d'approbation",
  "Date de visa",
  "Date de notification d'approbation",
  "Date d'enregistrement du marché",
  "Date de commencement des travaux"
];

function findEventDate(history: HistoryEvent[], actionString: string | null): Date | null {
    if (!actionString) return null;
    const event = history.find(h => h.action.includes(actionString));
    return event ? new Date(event.actionDate ?? event.timestamp) : null;
}

function MilestoneDelayReportPage() {
    const { projects, _hydrated } = useProjectStore();
    const { directions: allDirections } = useDirectionStore();
    const hasHydrated = useHasHydrated();

    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'delay', direction: 'desc'});
    const [directionFilter, setDirectionFilter] = useState<string>('all');
    const [daoFilter, setDaoFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all'); 
    
    // Always calculate these values even if we might not use them
    const directionMap = useMemo(() => new Map(allDirections.map(d => [d.id, d.abbreviation])), [allDirections]);
    const projectsWithLaunchDate = useMemo(() => projects.filter(p => p.dao.expectedLaunchDate), [projects]);

    const directionsForFilter = useMemo(() => {
        const usedDirectionIds = new Set(projectsWithLaunchDate.map(p => p.directionId));
        return allDirections.filter(d => usedDirectionIds.has(d.id));
    }, [projectsWithLaunchDate, allDirections]);
    
    const availableDaos = useMemo(() => {
        const filtered = directionFilter === 'all'
            ? projectsWithLaunchDate
            : projectsWithLaunchDate.filter(p => p.directionId === directionFilter);
        return ['all', ...Array.from(new Set(filtered.map(p => p.id)))];
    }, [projectsWithLaunchDate, directionFilter]);
    
    const daoMap = useMemo(() => new Map(projectsWithLaunchDate.map(p => [p.id, p.name])), [projectsWithLaunchDate]);

    useEffect(() => {
        setDaoFilter('all');
    }, [directionFilter]);

    const delayData: MilestoneDelayInfo[] = useMemo(() => {
        const allMilestones: MilestoneDelayInfo[] = [];

        projectsWithLaunchDate.forEach(project => {
            if (!project.dao.expectedLaunchDate) return;
            const launchDate = new Date(project.dao.expectedLaunchDate);
            const budget = project.dao.estimatedBudget;
            
            const nbrJoursOuverture = budget < 2000000 ? 21 : 40;
            const dateOuverture = addDays(launchDate, nbrJoursOuverture);
            const dateAchevement = addDays(dateOuverture, 15);
            const dateApprobation = addDays(dateOuverture, 60);
    
            const visaRequired = budget >= 1000000;
            const dateVisa = visaRequired ? addDays(dateApprobation, 20) : null;
            
            const dateNotification = dateVisa ?? dateApprobation;
            const dateEnregistrement = addDays(dateNotification, 10);
            const dateCommencement = addDays(dateEnregistrement, 10);

            const actualDates: Record<Milestone, Date | null> = {
              "Date d'ouverture": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'ouverture"]),
              "Date d'achèvement": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'achèvement"]),
              "Date d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'approbation"]),
              "Date de visa": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de visa"]),
              "Date de notification d'approbation": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de notification d'approbation"]),
              "Date d'enregistrement du marché": findEventDate(project.history, MILESTONE_ACTION_MAP["Date d'enregistrement du marché"]),
              "Date de commencement des travaux": findEventDate(project.history, MILESTONE_ACTION_MAP["Date de commencement des travaux"]),
            }
            
            const plannedDates: Record<Milestone, Date | null> = {
                "Date d'ouverture": dateOuverture,
                "Date d'achèvement": dateAchevement,
                "Date d'approbation": dateApprobation,
                "Date de visa": dateVisa,
                "Date de notification d'approbation": dateNotification,
                "Date d'enregistrement du marché": dateEnregistrement,
                "Date de commencement des travaux": dateCommencement,
            }

            Object.keys(plannedDates).forEach(milestoneKey => {
                const milestone = milestoneKey as Milestone;
                const plannedDate = plannedDates[milestone];
                const actualDate = actualDates[milestone];
                
                allMilestones.push({
                  projectId: project.id,
                  projectName: project.name,
                  milestone,
                  plannedDate,
                  actualDate,
                  delay: actualDate && plannedDate ? differenceInDays(actualDate, plannedDate) : null
                });
            });
          });
          return allMilestones;
    }, [projectsWithLaunchDate]);

    const filteredDelayData = useMemo(() => {
      return delayData.filter(item => {
        const project = projectsWithLaunchDate.find(p => p.id === item.projectId);
        if (!project) return false;

        if (directionFilter !== 'all' && project.directionId !== directionFilter) return false;
        if (daoFilter !== 'all' && item.projectId !== daoFilter) return false;
        
        if (statusFilter === 'retard' && (item.delay === null || item.delay <= 0)) return false;
        if (statusFilter === 'avance' && (item.delay === null || item.delay >= 0)) return false;
        if (statusFilter === 'attente' && item.actualDate !== null) return false;
        if (statusFilter === 'non_requis' && item.plannedDate !== null) return false;
        
        return true;
      });
    }, [delayData, projectsWithLaunchDate, directionFilter, daoFilter, statusFilter]);
    
    const kpiData = useMemo(() => {
        const completedMilestones = filteredDelayData.filter(item => item.actualDate !== null);
        const delayedMilestones = completedMilestones.filter(item => item.delay! > 0);
        
        const totalDelay = delayedMilestones.reduce((acc, item) => acc + item.delay!, 0);
        const averageDelay = delayedMilestones.length > 0 ? (totalDelay / delayedMilestones.length).toFixed(1) : '0';
        
        const onTimeCount = completedMilestones.filter(item => item.delay! <= 0).length;
        const onTimeRate = completedMilestones.length > 0 ? ((onTimeCount / completedMilestones.length) * 100).toFixed(0) : '100';

        return {
            totalAnalyzed: completedMilestones.length,
            averageDelay: `${averageDelay} jours`,
            onTimeRate: `${onTimeRate}%`,
        };
    }, [filteredDelayData]);

    const groupedAndSortedData = useMemo(() => {
        const groupedByDao: Record<string, { project: Project; milestones: MilestoneDelayInfo[] }> = filteredDelayData.reduce((acc, item) => {
          const project = projectsWithLaunchDate.find(p => p.id === item.projectId);
          if (!project) return acc;

          if (!acc[item.projectId]) {
            acc[item.projectId] = { project, milestones: [] };
          }
          acc[item.projectId].milestones.push(item);
          return acc;
        }, {} as Record<string, { project: Project; milestones: MilestoneDelayInfo[] }>);
        
        Object.values(groupedByDao).forEach(group => {
          group.milestones.sort((a, b) => {
            const aIndex = MILESTONE_ORDER.indexOf(a.milestone);
            const bIndex = MILESTONE_ORDER.indexOf(b.milestone);
            return aIndex - bIndex;
          });
        });
        
        const sortedEntries = Object.entries(groupedByDao).sort(([,a], [,b]) => {
          const aTotalDelay = a.milestones.reduce((sum, m) => sum + (m.delay || 0), 0);
          const bTotalDelay = b.milestones.reduce((sum, m) => sum + (m.delay || 0), 0);
          return sortConfig.direction === 'desc' ? bTotalDelay - aTotalDelay : aTotalDelay - bTotalDelay;
        });

        return sortedEntries;
    }, [filteredDelayData, projectsWithLaunchDate, sortConfig]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const SortableHeader = ({ sortKey, children, className }: { sortKey: string; children: React.ReactNode; className?: string }) => (
        <TableHead className={cn("cursor-pointer", className)} onClick={() => requestSort(sortKey)}>
            <div className="flex items-center gap-2">
                {children}
                {sortConfig.key === sortKey && <ArrowUpDown className="h-4 w-4" />}
            </div>
        </TableHead>
    );

    const getDelayBadge = (delay: number | null) => {
        if (delay === null) return <Badge variant="secondary">En attente</Badge>;
        if (delay > 0) return <Badge variant="destructive">{delay} jours de retard</Badge>;
        if (delay < 0) return <Badge variant="default">{Math.abs(delay)} jours d'avance</Badge>;
        return <Badge variant="outline">À temps</Badge>;
    };

    // Show loading skeleton while data is being fetched
    if (!_hydrated || !hasHydrated) {
        return <MilestoneDelayReportSkeleton />;
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <ListChecks className="w-8 h-8 text-primary" />
                        <div>
                            <CardTitle>Rapport de Retard sur Jalons</CardTitle>
                            <CardDescription>
                                Analyse détaillée des retards sur les jalons critiques des projets par rapport aux dates prévues.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-6">
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                            <KpiCard
                                title="Jalons analysés"
                                value={kpiData.totalAnalyzed}
                                icon={ListChecks}
                                description="Nombre total de jalons terminés"
                            />
                            <KpiCard
                                title="Retard moyen"
                                value={kpiData.averageDelay}
                                icon={Clock}
                                description="Moyenne des retards en jours"
                            />
                            <KpiCard
                                title="Taux ponctualité"
                                value={kpiData.onTimeRate}
                                icon={Percent}
                                description="Jalons terminés à temps"
                            />
                            <KpiCard
                                title="Jalons en retard"
                                value={filteredDelayData.filter(d => d.delay && d.delay > 0).length}
                                icon={Clock}
                                description="Nombre de jalons en retard"
                            />
                        </div>

                        <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
                            <div className="grid gap-2 flex-1">
                                <Label htmlFor="direction-filter">Direction</Label>
                                <Select value={directionFilter} onValueChange={setDirectionFilter}>
                                    <SelectTrigger id="direction-filter">
                                        <SelectValue placeholder="Toutes les directions" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Toutes les directions</SelectItem>
                                        {directionsForFilter.map(d => (
                                            <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2 flex-1">
                                <Label htmlFor="dao-filter">DAO</Label>
                                <Select value={daoFilter} onValueChange={setDaoFilter}>
                                    <SelectTrigger id="dao-filter">
                                        <SelectValue placeholder="Tous les DAOs" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Tous les DAOs</SelectItem>
                                        {availableDaos.filter(id => id !== 'all').map(id => (
                                            <SelectItem key={id} value={id}>{daoMap.get(id) || id}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2 flex-1">
                                <Label htmlFor="status-filter">Statut</Label>
                                <Select value={statusFilter} onValueChange={setStatusFilter}>
                                    <SelectTrigger id="status-filter">
                                        <SelectValue placeholder="Tous les statuts" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Tous les statuts</SelectItem>
                                        <SelectItem value="retard">En retard</SelectItem>
                                        <SelectItem value="avance">En avance</SelectItem>
                                        <SelectItem value="attente">En attente</SelectItem>
                                        <SelectItem value="non_requis">Non requis</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2 flex-1">
                                <Label>Trier par</Label>
                                <Button variant="outline" onClick={() => requestSort('delay')} className="w-full">
                                    <ArrowUpDown className="h-4 w-4 mr-2" />
                                    Retard
                                </Button>
                            </div>
                        </div>

                        <div className="rounded-md border">
                            <Table>
                                <TableHeader className="bg-muted">
                                    <TableRow>
                                        <SortableHeader sortKey="project">DAO</SortableHeader>
                                        <SortableHeader sortKey="milestone">Jalon</SortableHeader>
                                        <TableHead>Date prévue</TableHead>
                                        <TableHead>Date réelle</TableHead>
                                        <SortableHeader sortKey="delay">Retard</SortableHeader>
                                        <TableHead>Direction</TableHead>
                                        <TableHead>Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {groupedAndSortedData.length > 0 ? (
                                        groupedAndSortedData.map(([projectId, { project, milestones }]) => (
                                            milestones.map((milestone, index) => (
                                                <TableRow key={`${projectId}-${index}`}>
                                                    {index === 0 && (
                                                        <TableCell rowSpan={milestones.length} className="font-medium">
                                                            {project.name}
                                                        </TableCell>
                                                    )}
                                                    <TableCell>{milestone.milestone}</TableCell>
                                                    <TableCell>
                                                        {milestone.plannedDate ? formatDateTime(milestone.plannedDate, 'dd/MM/yyyy') : '-'}
                                                    </TableCell>
                                                    <TableCell>
                                                        {milestone.actualDate ? formatDateTime(milestone.actualDate, 'dd/MM/yyyy') : '-'}
                                                    </TableCell>
                                                    <TableCell>
                                                        {getDelayBadge(milestone.delay)}
                                                    </TableCell>
                                                    <TableCell>
                                                        {directionMap.get(project.directionId) || project.directionId}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Button variant="outline" size="sm" asChild>
                                                            <TransitionLink href={`/dao/${projectId}`}>
                                                                Voir
                                                            </TransitionLink>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={7} className="h-24 text-center">
                                                Aucune donnée à afficher.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export default withAuth(MilestoneDelayReportPage, ['Admin']);