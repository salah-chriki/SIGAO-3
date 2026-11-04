
'use client';

import { Suspense, useMemo, useState, useEffect } from 'react';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { Clock, Coins, FileText, Hash, ListChecks, Package, Percent, Printer } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { differenceInDays } from 'date-fns';
import type { Project, Market } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { TransitionLink } from '@/components/shared/transition-link';
import { withAuth } from '@/hooks/withAuth';
import { ReportsPageSkeleton } from '@/components/ui/loading-skeletons';
import { formatDateTime } from '@/lib/formatDateTime';
import { getProjectLaunchDateInfo } from '@/lib/launch-date';
import { calculateTimelineDates } from '@/lib/timeline-logic';
import {
    AO_MILESTONE_ACTION_MAP,
    MARKET_MILESTONE_ACTION_MAP,
    findEventDateForAo,
    findEventDateForMarket,
    processTimelineSteps,
    getMarketAwardedAmount,
    type TimelineMilestone
} from '@/lib/milestone-utils';
import { useProjectsDataset } from '@/hooks/use-projects-dataset';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { Pagination } from '@/components/shared/pagination';
import { paginate } from '@/lib/pagination';

type MilestoneItem = {
    label: string;
    plannedDate: Date | null;
    originalDate?: Date | null;
    actualDate: Date | null;
    delay: number | null;
};

type MarketTimeline = {
    market: Market;
    reference: string;
    amount: number;
    milestones: MilestoneItem[];
};

type DaoReport = {
    project: Project;
    direction: string;
    division: string;
    launchDate: Date;
    fromCeValidation: boolean;
    aoMilestones: MilestoneItem[];
    aoDelay: number;
    marketTimelines: MarketTimeline[];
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

function MilestoneDelayReportPage() {
    useProjectsDataset();
    const { user } = useAuthStore();
    const projects = useProjectStore(state => state.projects);
    const projectsLoaded = useProjectStore(state => state._hydrated);
    const { directions: allDirections } = useDirectionStore();
    const { divisions: allDivisions } = useDivisionStore();
    const directionMap = useMemo(() => new Map(allDirections.map(d => [d.id, d.abbreviation])), [allDirections]);
    const divisionMap = useMemo(() => new Map(allDivisions.map(d => [d.id, d.abbreviation])), [allDivisions]);

    const [directionFilter, setDirectionFilter] = useState<string>('all');
    const [daoFilter, setDaoFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<string>('all');

    const projectsWithLaunchDate = useMemo(() => {
        const filtered = projects.filter(p => !!getProjectLaunchDateInfo(p).launchDate);
        return filtered;
    }, [projects, user]);

    const directionsForFilter = useMemo(() => {
        const usedDirectionIds = new Set(projectsWithLaunchDate.map(p => p.directionId));
        return allDirections.filter(d => usedDirectionIds.has(d.id));
    }, [projectsWithLaunchDate, allDirections]);

    const availableDaos = useMemo(() => {
        const filtered = directionFilter === 'all'
            ? projectsWithLaunchDate
            : projectsWithLaunchDate.filter(p => p.directionId === directionFilter);
        const ids = Array.from(new Set(filtered.map(p => p.id).filter((id): id is string => !!id)));
        return ['all', ...ids];
    }, [projectsWithLaunchDate, directionFilter]);

    const daoMap = useMemo(() => new Map(projectsWithLaunchDate.map(p => [p.id, p.name])), [projectsWithLaunchDate]);

    useEffect(() => {
        setDaoFilter('all');
    }, [directionFilter]);

    // Build structured report data with AO + Market separation
    const daoReports: DaoReport[] = useMemo(() => {
        return projectsWithLaunchDate.map(project => {
            const { launchDate, fromCeValidation } = getProjectLaunchDateInfo(project);
            if (!launchDate) return null;
            const totalBudget = project.dao.lots.reduce((sum, lot) => sum + (lot.estimatedBudget || 0), 0);
            const dates = calculateTimelineDates(launchDate, totalBudget, 0);

            // AO-level milestones - use processTimelineSteps for delay cascading
            const aoInitialSteps: TimelineMilestone[] = [
                {
                    label: "Date d'ouverture",
                    plannedDate: dates.dateOuverture,
                    actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP["Date d'ouverture"]),
                },
                {
                    label: "Date d'achèvement",
                    plannedDate: dates.dateAchevement,
                    actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP["Date d'achèvement"]),
                }
            ];

            // Process AO milestones with delay cascading
            const { items: processedAoMilestones, finalDelay: aoDelay } = processTimelineSteps(aoInitialSteps, 0);
            const aoMilestones: MilestoneItem[] = processedAoMilestones.map(m => ({
                label: m.label,
                plannedDate: m.plannedDate,
                originalDate: m.originalDate,
                actualDate: m.actualDate,
                delay: m.delay ?? null
            }));

            // Market-level timelines
            const markets = (project.markets || []).filter(m => m.stage !== 'CLOSED');
            const marketTimelines: MarketTimeline[] = markets.map((market, idx) => {
                const marketId = market.id || '';
                // Get awarded bid amount for each lot in the market (for display and visa calculation)
                const marketAmount = getMarketAwardedAmount(market.lots);
                // Use awarded amount for timeline calculation (visa requirement based on actual contract value)
                const marketDates = calculateTimelineDates(launchDate, totalBudget, marketAmount);

                const marketInitialSteps: TimelineMilestone[] = [
                    {
                        label: "Date d'approbation",
                        plannedDate: marketDates.dateApprobation,
                        actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'approbation"], marketId),
                    },
                    // Only include visa if required
                    ...(marketDates.dateVisa ? [{
                        label: "Date de visa",
                        plannedDate: marketDates.dateVisa,
                        actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de visa"], marketId),
                    }] : []),
                    {
                        label: "Date de notification d'approbation",
                        plannedDate: marketDates.dateNotification,
                        actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de notification d'approbation"], marketId),
                    },
                    {
                        label: "Date d'enregistrement du marché",
                        plannedDate: marketDates.dateEnregistrement,
                        actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date d'enregistrement du marché"], marketId),
                    },
                    {
                        label: "Date de commencement des travaux",
                        plannedDate: marketDates.dateCommencement,
                        actualDate: findEventDateForMarket(project.history, MARKET_MILESTONE_ACTION_MAP["Date de commencement des travaux"], marketId),
                    }
                ];

                // Process market milestones with delay cascading - start with AO's final delay
                const { items: processedMarketMilestones } = processTimelineSteps(marketInitialSteps, aoDelay);
                const milestones: MilestoneItem[] = processedMarketMilestones.map(m => ({
                    label: m.label,
                    plannedDate: m.plannedDate,
                    originalDate: m.originalDate,
                    actualDate: m.actualDate,
                    delay: m.delay ?? null
                }));

                return {
                    market,
                    reference: market.reference || `Marché ${idx + 1}`,
                    amount: marketAmount,
                    milestones
                };
            });

            return {
                project,
                direction: directionMap.get(project.directionId) || project.directionId,
                division: divisionMap.get(project.divisionId || '') || '',
                launchDate,
                fromCeValidation,
                aoMilestones,
                aoDelay,
                marketTimelines
            };
        }).filter((r): r is DaoReport => r !== null);
    }, [projectsWithLaunchDate, directionMap, divisionMap]);

    // Filter and sort the reports
    const filteredReports = useMemo(() => {
        const filtered = daoReports.filter(report => {
            if (directionFilter !== 'all' && report.project.directionId !== directionFilter) return false;
            if (daoFilter !== 'all' && report.project.id !== daoFilter) return false;

            // Status filter applies to all milestones
            if (statusFilter !== 'all') {
                const allMilestones = [
                    ...report.aoMilestones,
                    ...report.marketTimelines.flatMap(mt => mt.milestones)
                ];

                const hasMatchingMilestone = allMilestones.some(m => {
                    if (statusFilter === 'retard') return m.delay !== null && m.delay > 0;
                    if (statusFilter === 'avance') return m.delay !== null && m.delay < 0;
                    if (statusFilter === 'attente') return m.actualDate === null && m.plannedDate !== null;
                    if (statusFilter === 'non_requis') return m.plannedDate === null;
                    return true;
                });

                if (!hasMatchingMilestone) return false;
            }

            return true;
        });
        return filtered;
    }, [daoReports, directionFilter, daoFilter, statusFilter]);

    // Paging is over appels d'offres (a DAO's rows stay together); the KPIs above cover every filtered report
    const filterKey = `${directionFilter}|${daoFilter}|${statusFilter}`;
    const { page, pageSize, setPage, setPageSize } = useUrlPaging(filterKey, filteredReports.length);
    const pageReports = useMemo(() => paginate(filteredReports, page, pageSize), [filteredReports, page, pageSize]);

    // KPI calculations
    const kpiData = useMemo(() => {
        const allMilestones = filteredReports.flatMap(r => [
            ...r.aoMilestones,
            ...r.marketTimelines.flatMap(mt => mt.milestones)
        ]);

        const completedMilestones = allMilestones.filter(m => m.actualDate !== null);
        const delayedMilestones = completedMilestones.filter(m => m.delay !== null && m.delay > 0);

        const totalDelay = delayedMilestones.reduce((acc, m) => acc + (m.delay || 0), 0);
        const averageDelay = delayedMilestones.length > 0
            ? (totalDelay / delayedMilestones.length).toFixed(1).replace(/\.0$/, '')
            : '0';

        const onTimeCount = completedMilestones.filter(m => m.delay !== null && m.delay <= 0).length;
        const onTimeRate = completedMilestones.length > 0 ? ((onTimeCount / completedMilestones.length) * 100).toFixed(0) : '100';

        return {
            totalAnalyzed: completedMilestones.length,
            averageDelay: `${averageDelay} jours`,
            onTimeRate: `${onTimeRate}%`,
        };
    }, [filteredReports]);

    const getDelayBadge = (delay: number | null, plannedDate: Date | null, actualDate: Date | null) => {
        if (plannedDate === null) return <Badge variant="outline">Non Requis</Badge>;

        if (actualDate) { // Milestone is completed
            if (delay === null) return <Badge variant="secondary">Terminé</Badge>; // Should not happen if actualDate is set, but for safety
            if (delay < 0) return <Badge className="bg-chart-2/20 text-chart-S2 border-chart-2/40">{`${Math.abs(delay)}j en avance`}</Badge>;
            if (delay === 0) return <Badge className="bg-chart-2/20 text-chart-2 border-chart-2/40">À temps</Badge>;
            if (delay > 0 && delay <= 7) return <Badge className="bg-chart-5/20 text-chart-5 border-chart-5/40">{`${delay}j de retard`}</Badge>;
            return <Badge variant="destructive">{`${delay}j de retard`}</Badge>;
        }

        // Milestone is pending
        const today = new Date();
        const diff = differenceInDays(plannedDate, today);

        if (diff < 0) {
            return <Badge variant="destructive">{`En retard de ${Math.abs(diff)} j`}</Badge>;
        }
        if (diff === 0) {
            return <Badge variant="warning">Aujourd'hui</Badge>;
        }
        return <Badge variant="outline">{`Dans ${diff} j`}</Badge>;
    }

    return (
        <div className="space-y-6">
            <div className="space-y-1">
                <h1 className="text-3xl md:text-4xl font-bold font-headline">Rapport sur les Délais des Jalons</h1>
                <p className="text-lg text-muted-foreground">
                    Analyse du respect des délais entre les dates prévisionnelles et réelles des étapes clés du cycle de vie des appels d’offres.
                </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <KpiCard title="Jalons Analysés" value={kpiData.totalAnalyzed} icon={ListChecks} description="Nombre total de jalons avec une date réelle." />
                <KpiCard title="Retard Moyen" value={kpiData.averageDelay} icon={Clock} description="Retard moyen pour les jalons terminés en retard." />
                <KpiCard title="Taux de Respect des Délais" value={kpiData.onTimeRate} icon={Percent} description="Pourcentage des jalons terminés à temps ou en avance." />
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Analyse Détaillée par appel d'offres</CardTitle>
                    <CardDescription>
                        Filtrez et triez les données pour identifier les goulots d'étranglement et les performances par appel d'offres.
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
                                <Label htmlFor="dao-filter">Appel d'offres</Label>
                                <Select value={daoFilter} onValueChange={setDaoFilter} disabled={availableDaos.length <= 1}>
                                    <SelectTrigger id="dao-filter" className="w-[300px]"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {availableDaos.map(pId => <SelectItem key={pId} value={pId}>{pId === 'all' ? 'Tous les appels d’offres' : (daoMap.get(pId) || pId)}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="flex items-center gap-2">
                                <Label htmlFor="status-filter">Statut respect du délai</Label>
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

                    {/* Flat Report Table with Hierarchical Structure */}
                    <div className="border rounded-lg overflow-hidden">
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-muted/50">
                                    <TableHead className="font-semibold w-[22%]">Appel d'offres</TableHead>
                                    <TableHead className="font-semibold w-[18%]">Section</TableHead>
                                    <TableHead className="font-semibold w-[22%]">Étape Jalon</TableHead>
                                    <TableHead className="font-semibold w-[12%]">Date Prévue</TableHead>
                                    <TableHead className="font-semibold w-[12%]">Date Réelle</TableHead>
                                    <TableHead className="font-semibold text-right">Respect du délai</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {!projectsLoaded ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                                            Chargement des appels d'offres…
                                        </TableCell>
                                    </TableRow>
                                ) : pageReports.length > 0 ? (
                                    pageReports.map((report, reportIdx) => {
                                        // Calculate total rows for this DAO (AO + all markets)
                                        const totalMilestones = report.aoMilestones.length +
                                            report.marketTimelines.reduce((sum, mt) => sum + mt.milestones.length, 0);

                                        // Build all rows for this DAO
                                        const rows: React.ReactNode[] = [];
                                        let rowIndex = 0;

                                        // AO milestones
                                        report.aoMilestones.forEach((m, mIdx) => {
                                            const isFirstOfDao = rowIndex === 0;
                                            const isFirstOfSection = mIdx === 0;

                                            rows.push(
                                                <TableRow
                                                    key={`${report.project.id}-ao-${m.label}`}
                                                    className={cn(
                                                        reportIdx % 2 === 0 ? 'bg-background' : 'bg-muted/20',
                                                        'hover:bg-muted/40 transition-colors'
                                                    )}
                                                >
                                                    {isFirstOfDao && (
                                                        <TableCell rowSpan={totalMilestones} className="align-top border-r font-medium">
                                                            <div className="space-y-1.5">
                                                                <TransitionLink href={`/dao/${report.project.id}`} className="text-primary hover:underline font-semibold">
                                                                    {report.project.name}
                                                                </TransitionLink>
                                                                <div className="text-xs text-muted-foreground space-y-0.5">
                                                                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                                                                        <Hash className="h-4 w-4 text-muted-foreground" />
                                                                        <span>{report.project.dao.reference || 'Référence non définie'}</span>
                                                                    </p>
                                                                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                                                                        <Coins className="h-4 w-4 text-muted-foreground" />
                                                                        <span>{report.project.dao.estimatedBudget?.toLocaleString('fr-FR')} MAD</span>
                                                                    </p>
                                                                    <p>{report.direction}{report.division ? `/${report.division}` : ''} • {report.project.dao.lots?.length || 0} lot(s)</p>
                                                                    {report.project.dao.expectedLaunchDate && (
                                                                        <p>
                                                                            Date prévue pour lancement: {formatDateTime(report.project.dao.expectedLaunchDate, 'd MMMM yyyy', false)}
                                                                        </p>
                                                                    )}
                                                                    {report.fromCeValidation && (
                                                                        <p>
                                                                            Validation CE: {formatDateTime(report.launchDate, 'd MMMM yyyy')}
                                                                        </p>
                                                                    )}                                                                    
                                                                    {report.marketTimelines.length > 0 && (
                                                                        <p>{report.marketTimelines.length} marché(s) actif(s)</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </TableCell>
                                                    )}
                                                    {isFirstOfSection && (
                                                        <TableCell rowSpan={report.aoMilestones.length} className="align-top border-r">
                                                            <div className="flex items-center gap-1.5">
                                                                <FileText className="h-3.5 w-3.5 text-primary" />
                                                                <span className="font-medium text-sm">Appel d'Offres</span>
                                                            </div>
                                                        </TableCell>
                                                    )}
                                                    <TableCell className="text-sm">{m.label}</TableCell>
                                                    <TableCell className="text-sm">
                                                        {m.plannedDate ? (
                                                            <div className="flex flex-col">
                                                                <span className="whitespace-nowrap">{formatDateTime(m.plannedDate, 'd MMMM yyyy')}</span>
                                                                {/* {m.originalDate && m.plannedDate.getTime() !== m.originalDate.getTime() && (
                                                                    <span className="text-xs text-muted-foreground line-through">
                                                                        {formatDateTime(m.originalDate, 'd MMM')}
                                                                    </span>
                                                                )} */}
                                                            </div>
                                                        ) : <Badge variant="outline">Non Requis</Badge>}
                                                    </TableCell>
                                                    <TableCell className="text-sm whitespace-nowrap">
                                                        {m.actualDate ? formatDateTime(m.actualDate, 'd MMMM yyyy') : <span className="text-muted-foreground">—</span>}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        {getDelayBadge(m.delay, m.plannedDate, m.actualDate)}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                            rowIndex++;
                                        });

                                        // Market milestones
                                        report.marketTimelines.forEach((mt, mtIdx) => {
                                            mt.milestones.forEach((m, mIdx) => {
                                                const isFirstOfSection = mIdx === 0;

                                                rows.push(
                                                    <TableRow
                                                        key={`${report.project.id}-market-${mtIdx}-${m.label}`}
                                                        className={cn(
                                                            reportIdx % 2 === 0 ? 'bg-background' : 'bg-muted/20',
                                                            isFirstOfSection && 'border-t-2 border-t-primary/20',
                                                            'hover:bg-muted/40 transition-colors'
                                                        )}
                                                    >
                                                        {isFirstOfSection && (
                                                            <TableCell rowSpan={mt.milestones.length} className="align-top border-r">
                                                                <div className="space-y-0.5">
                                                                    <div className="flex items-center gap-1.5">
                                                                        <Package className="h-3.5 w-3.5 text-chart-4" />
                                                                        <span className="font-medium text-sm">{mt.reference}</span>
                                                                    </div>
                                                                    <p className="text-xs text-muted-foreground">
                                                                        {mt.amount.toLocaleString('fr-FR')} MAD
                                                                    </p>
                                                                </div>
                                                            </TableCell>
                                                        )}
                                                        <TableCell className="text-sm">{m.label}</TableCell>
                                                        <TableCell className="text-sm">
                                                            {m.plannedDate ? (
                                                                <div className="flex flex-col">
                                                                    <span className="whitespace-nowrap">{formatDateTime(m.plannedDate, 'd MMMM yyyy')}</span>
                                                                    {/* {m.originalDate && m.plannedDate.getTime() !== m.originalDate.getTime() && (
                                                                        <span className="text-xs text-muted-foreground line-through">
                                                                            {formatDateTime(m.originalDate, 'd MMM')}
                                                                        </span>
                                                                    )} */}
                                                                </div>
                                                            ) : <Badge variant="outline">Non Requis</Badge>}
                                                        </TableCell>
                                                        <TableCell className="text-sm whitespace-nowrap">
                                                            {m.actualDate ? formatDateTime(m.actualDate, 'd MMMM yyyy') : <span className="text-muted-foreground">—</span>}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            {getDelayBadge(m.delay, m.plannedDate, m.actualDate)}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                                rowIndex++;
                                            });
                                        });

                                        // Add separator row between DAOs (except for last one)
                                        if (reportIdx < pageReports.length - 1) {
                                            rows.push(
                                                <TableRow key={`separator-${report.project.id}`} className="h-2 bg-muted/60 hover:bg-muted/60">
                                                    <TableCell colSpan={6} className="p-0"></TableCell>
                                                </TableRow>
                                            );
                                        }

                                        return rows;
                                    })
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-24 text-center">
                                            <div className="flex flex-col items-center gap-2">
                                                <FileText className="h-8 w-8 text-muted-foreground/50" />
                                                <p className="text-muted-foreground">Aucun appel d'offres ne correspond aux filtres sélectionnés.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="no-print">
                        <Pagination
                            page={page}
                            pageSize={pageSize}
                            total={filteredReports.length}
                            onPageChange={setPage}
                            onPageSizeChange={setPageSize}
                        />
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

const AuthedMilestoneDelayReportPage = withAuth(MilestoneDelayReportPage, ['Admin', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function ReportsPage() {
    return (
        <Suspense fallback={<ReportsPageSkeleton />}>
            <AuthedMilestoneDelayReportPage />
        </Suspense>
    );
}
