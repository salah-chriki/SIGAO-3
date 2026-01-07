
'use client';

import { useMemo, useState, useEffect } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { ArrowUpDown, Clock, ListChecks, Package, Percent, Printer } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { differenceInDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Project, HistoryEvent, Market } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useDirectionStore } from '@/stores/direction-store';
import { HISTORY_ACTIONS } from '@/lib/organization';
import { TransitionLink } from '@/components/shared/transition-link';
import { withAuth } from '@/hooks/withAuth';
import { formatDateTime } from '@/lib/formatDateTime';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { TimelineTable } from '@/components/shared/timeline-table';
import { calculateTimelineDates, getDelayInfo } from '@/lib/timeline-logic';

type Milestone = "Date d'ouverture" | "Date d'achèvement" | "Date d'approbation" | "Date de visa" | "Date de notification d'approbation" | "Date d'enregistrement du marché" | "Date de commencement des travaux";

type MilestoneDelayInfo = {
    projectId: string;
    projectName: string;
    marketId: string;
    marketReference: string;
    milestone: Milestone;
    plannedDate: Date | null;
    actualDate: Date | null;
    delay: number | null;
};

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
    "Date d'enregistrement du marché": HISTORY_ACTIONS.MARKET_HANDOVER_CONFIRMED,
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

function findEventDate(history: HistoryEvent[], actionString: string | null, marketId: string): Date | null {
    if (!actionString) return null;
    const event = history.find(h => h.action.includes(actionString) && h.marketId === marketId);
    return event ? new Date(formatDateTime(event.actionDate ?? event.timestamp)) : null;
}

function MilestoneDelayReportPage() {
    const { projects } = useProjectStore();
    const { directions: allDirections } = useDirectionStore();
    const directionMap = useMemo(() => new Map(allDirections.map(d => [d.id, d.abbreviation])), [allDirections]);


    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({ key: 'delay', direction: 'desc' });
    const [directionFilter, setDirectionFilter] = useState<string>('all');
    const [daoFilter, setDaoFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');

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
            const launchDate = project.dao.expectedLaunchDate ? new Date(formatDateTime(project.dao.expectedLaunchDate)) : null;
            if (!launchDate) return;

            const markets = (project.markets || []).filter(m => m.stage !== 'CLOSED');
            const totalBudget = project.dao.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

            markets.forEach((market, marketIndex) => {
                const marketId = market.id || '';
                const marketReference = market.reference || `Marché ${marketIndex + 1}`;
                const marketEstimation = market.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);

                const dates = calculateTimelineDates(launchDate, totalBudget, marketEstimation);

                const milestoneConfig: { label: Milestone; plannedDate: Date | null }[] = [
                    { label: "Date d'ouverture", plannedDate: dates.dateOuverture },
                    { label: "Date d'achèvement", plannedDate: dates.dateAchevement },
                    { label: "Date d'approbation", plannedDate: dates.dateApprobation },
                    { label: "Date de visa", plannedDate: dates.dateVisa },
                    { label: "Date de notification d'approbation", plannedDate: dates.dateNotification },
                    { label: "Date d'enregistrement du marché", plannedDate: dates.dateEnregistrement },
                    { label: "Date de commencement des travaux", plannedDate: dates.dateCommencement },
                ];

                milestoneConfig.forEach(cfg => {
                    const actualDate = findEventDate(project.history, MILESTONE_ACTION_MAP[cfg.label], marketId);
                    allMilestones.push({
                        projectId: project.id || '',
                        projectName: project.name || '',
                        marketId,
                        marketReference,
                        milestone: cfg.label,
                        plannedDate: cfg.plannedDate,
                        actualDate,
                        delay: actualDate && cfg.plannedDate ? differenceInDays(actualDate, cfg.plannedDate) : null
                    });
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
        // Group by market (projectId + marketId combo)
        const groupedByMarket: Record<string, { project: Project; marketId: string; marketReference: string; milestones: MilestoneDelayInfo[] }> = filteredDelayData.reduce((acc, item) => {
            const project = projectsWithLaunchDate.find(p => p.id === item.projectId);
            if (!project) return acc;
            const groupKey = `${item.projectId}-${item.marketId}`;
            if (!acc[groupKey]) {
                acc[groupKey] = { project, marketId: item.marketId, marketReference: item.marketReference, milestones: [] };
            }
            acc[groupKey].milestones.push(item);
            return acc;
        }, {} as Record<string, { project: Project; marketId: string; marketReference: string; milestones: MilestoneDelayInfo[] }>);

        let marketGroups = Object.values(groupedByMarket).map(group => {
            // Build milestones in fixed order
            const milestonesInOrder = MILESTONE_ORDER
                .map(milestoneType => group.milestones.find(m => m.milestone === milestoneType))
                .filter(Boolean) as MilestoneDelayInfo[];

            // Calculate budget from market lots
            const market = group.project.markets?.find(m => m.id === group.marketId);
            const estimation = market ? market.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0) : 0;

            return {
                projectId: group.project.id,
                projectName: group.project.name,
                marketId: group.marketId,
                marketReference: group.marketReference,
                estimation,
                launchDate: group.project.dao.expectedLaunchDate,
                direction: directionMap.get(group.project.directionId) || group.project.directionId,
                milestones: milestonesInOrder,
                maxDelay: Math.max(...milestonesInOrder.map(m => m.delay ?? -Infinity)),
            };
        });

        if (sortConfig.key) {
            marketGroups.sort((a, b) => {
                let aValue: string | number;
                let bValue: string | number;

                if (sortConfig.key === 'projectName') {
                    aValue = a.projectName || '';
                    bValue = b.projectName || '';
                } else if (sortConfig.key === 'delay') {
                    const delayA = a.maxDelay === -Infinity ? -1e9 : a.maxDelay;
                    const delayB = b.maxDelay === -Infinity ? -1e9 : b.maxDelay;
                    aValue = delayA;
                    bValue = delayB;
                }
                else {
                    aValue = a.projectName || '';
                    bValue = b.projectName || '';
                }

                if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }
        return marketGroups;
    }, [filteredDelayData, projectsWithLaunchDate, sortConfig, directionMap]);

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
        setSortConfig({ key, direction });
    };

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
                return <Badge variant="outline">{`Dans ${delay} j`}</Badge>;
        }
    }

    const SortableHeader = ({ sortKey, children, className }: { sortKey: string; children: React.ReactNode; className?: string }) => (
        <TableHead className={cn("cursor-pointer whitespace-nowrap", className)} onClick={() => requestSort(sortKey)}>
            <div className="flex items-center gap-2">
                {children}
                {sortConfig.key === sortKey && <ArrowUpDown className="h-4 w-4" />}
            </div>
        </TableHead>
    );

    return (
        <div className="space-y-6">
            <div className="space-y-1">
                <h1 className="text-3xl md:text-4xl font-bold font-headline">Rapport sur les Délais des Jalons</h1>
                <p className="text-lg text-muted-foreground">
                    Analyse des écarts entre les dates prévisionnelles et réelles pour les étapes clés du cycle de vie des AOs.
                </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <KpiCard title="Jalons Analysés" value={kpiData.totalAnalyzed} icon={ListChecks} description="Nombre total de jalons avec une date réelle." />
                <KpiCard title="Retard Moyen" value={kpiData.averageDelay} icon={Clock} description="Retard moyen pour les jalons terminés en retard." />
                <KpiCard title="Taux de Respect des Délais" value={kpiData.onTimeRate} icon={Percent} description="Pourcentage des jalons terminés à temps ou en avance." />
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Analyse Détaillée par Marché</CardTitle>
                    <CardDescription>
                        Filtrez et triez les données pour identifier les goulots d'étranglement et les performances par marché.
                    </CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="flex flex-col md:flex-row gap-4 justify-between items-center p-4 border rounded-lg bg-muted/50 mb-4 no-print">
                        <div className="flex flex-wrap items-center gap-4">
                            <div className="flex items-center gap-2">
                                <Label htmlFor="direction-filter">Direction</Label>
                                <Select value={directionFilter} onValueChange={setDirectionFilter}>
                                    <SelectTrigger id="direction-filter" className="w-[200px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Toutes les directions</SelectItem>
                                        {directionsForFilter.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Label htmlFor="dao-filter">DAO</Label>
                                <Select value={daoFilter} onValueChange={setDaoFilter} disabled={availableDaos.length <= 1}>
                                    <SelectTrigger id="dao-filter" className="w-[300px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {availableDaos.map(pId => <SelectItem key={pId} value={pId || ''}>{pId === 'all' ? 'Tous les AOs' : daoMap.get(pId || '')}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Label htmlFor="status-filter">Statut Écart</Label>
                                <Select value={statusFilter} onValueChange={setStatusFilter}>
                                    <SelectTrigger id="status-filter" className="w-[150px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Tous</SelectItem>
                                        <SelectItem value="retard">En retard</SelectItem>
                                        <SelectItem value="avance">En avance</SelectItem>
                                        <SelectItem value="attente">En attente</SelectItem>
                                        <SelectItem value="non_requis">Non Requis</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <Button variant="outline" className="ml-auto" onClick={() => window.print()}>
                            <Printer className="mr-2 h-4 w-4" />
                            Imprimer
                        </Button>
                    </div>

                    <Accordion type="multiple" defaultValue={groupedAndSortedData.slice(0, 5).map(g => `${g.projectId}-${g.marketId}`)} className="space-y-3">
                        {groupedAndSortedData.length > 0 ? (
                            groupedAndSortedData.map((group) => (
                                <AccordionItem key={`${group.projectId}-${group.marketId}`} value={`${group.projectId}-${group.marketId}`} className="border rounded-lg px-4">
                                    <AccordionTrigger className="hover:no-underline py-3">
                                        <div className="flex items-center justify-between w-full pr-4">
                                            <div className="flex items-center gap-3">
                                                <Package className="h-4 w-4 text-primary" />
                                                <div className="flex flex-col items-start">
                                                    <span className="font-semibold text-sm text-primary">{group.marketReference}</span>
                                                    <TransitionLink href={`/dao/${group.projectId}`} className="text-xs text-muted-foreground hover:underline">{group.projectName}</TransitionLink>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                                <span>{group.direction}</span>
                                                <span className="font-medium">{group.estimation.toLocaleString('fr-FR')} MAD</span>
                                                {group.maxDelay !== -Infinity && group.maxDelay > 0 && (
                                                    <Badge variant="destructive" className="text-xs">{group.maxDelay}j retard max</Badge>
                                                )}
                                            </div>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent>
                                        <div className="border rounded-lg shadow-sm mb-2">
                                            <TimelineTable items={group.milestones.map(m => ({ label: m.milestone, plannedDate: m.plannedDate, actualDate: m.actualDate }))} />
                                        </div>
                                    </AccordionContent>
                                </AccordionItem>
                            ))
                        ) : (
                            <div className="text-center py-12 border-2 border-dashed rounded-lg">
                                <Package className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                                <p className="text-muted-foreground">Aucun marché ne correspond aux filtres sélectionnés.</p>
                            </div>
                        )}
                    </Accordion>
                </CardContent>
            </Card>
        </div>
    );
}

export default withAuth(MilestoneDelayReportPage, ['Admin']);
