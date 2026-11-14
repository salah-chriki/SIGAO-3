'use client';

import { Suspense, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import React from 'react';
import { Clock, Coins, FileText, Hash, ListChecks, Package, Percent, Printer } from 'lucide-react';
import { OrgUnit } from '@/components/shared/org-unit';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { differenceInDays } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { matchesSearch, searchWords } from '@/lib/search-text';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { TransitionLink } from '@/components/shared/transition-link';
import { withAuth } from '@/hooks/withAuth';
import { ReportsPageSkeleton } from '@/components/ui/loading-skeletons';
import { formatDateTime } from '@/lib/formatDateTime';
import { getProjectLaunchDateInfo, type LaunchDateSource } from '@/lib/launch-date';
import { calculateTimelineDates } from '@/lib/timeline-logic';
import {
  AO_MILESTONE_ACTION_MAP,
  MARKET_MILESTONE_ACTION_MAP,
  findEventDateForAo,
  findEventDateForMarket,
  processTimelineSteps,
  type TimelineMilestone,
} from '@/lib/milestone-utils';
import { useDelayReport } from '@/hooks/use-delay-report';
import type { DelayReportRow } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { Pagination } from '@/components/shared/pagination';
import { paginate } from '@/lib/pagination';
import { formatMAD } from '@/lib/format-amount';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { FilterBar, ResultCount } from '@/components/shared/list-filters';
import { PAGE_STACK } from '@/lib/page-frames';

type MilestoneItem = {
  label: string;
  plannedDate: Date | null;
  originalDate?: Date | null;
  actualDate: Date | null;
  delay: number | null;
};

type MarketTimeline = {
  market: DelayReportRow['markets'][number];
  reference: string;
  amount: number;
  milestones: MilestoneItem[];
};

type DaoReport = {
  project: DelayReportRow;
  direction: string;
  division: string;
  launchDate: Date;
  fromCeValidation: boolean;
  aoMilestones: MilestoneItem[];
  aoDelay: number;
  marketTimelines: MarketTimeline[];
};

/**
 * A milestone's delay status, as its badge shows it. The status filter uses the same rule, so "En retard" lists the
 * milestones shown in red: done late, or not done and past their planned date.
 */
type MilestoneStatus = 'retard' | 'a_temps' | 'avance' | 'attente' | 'non_requis';

function milestoneStatus(m: Pick<MilestoneItem, 'delay' | 'plannedDate' | 'actualDate'>, today: Date): MilestoneStatus {
  if (m.plannedDate === null) return 'non_requis';
  if (m.actualDate) {
    if (m.delay !== null && m.delay > 0) return 'retard';
    if (m.delay !== null && m.delay < 0) return 'avance';
    return 'a_temps';
  }
  return differenceInDays(m.plannedDate, today) < 0 ? 'retard' : 'attente';
}

const STATUS_OPTIONS: { value: MilestoneStatus; label: string }[] = [
  { value: 'retard', label: 'En retard' },
  { value: 'a_temps', label: 'À temps' },
  { value: 'avance', label: 'En avance' },
  { value: 'attente', label: 'En attente' },
  { value: 'non_requis', label: 'Non requis' },
];

/** Each filter's URL parameter */
const REPORT_FILTER_PARAMS = {
  search: 'q',
  directionId: 'direction',
  divisionId: 'division',
  daoId: 'ao',
  launchYear: 'annee',
  status: 'statut',
} as const;
const REPORT_TEXT_FILTERS = ['search'] as const;

/** A report row as the launch-date rule reads a project */
const launchDateSource = (row: DelayReportRow): LaunchDateSource => ({
  history: row.history,
  dao: { expectedLaunchDate: row.expectedLaunchDate },
});

const KpiCard = ({
  title,
  value,
  icon: Icon,
  description,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  description?: string;
}) => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-4 w-4 text-muted-foreground" />
    </CardHeader>
    <CardContent>
      <div className="text-2xl font-semibold">{value}</div>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </CardContent>
  </Card>
);

function MilestoneDelayReportPage() {
  // perf/adr/0002: this page's own rows (GET /projects/delay-report), not the global project list
  const { rows: projects, loaded: projectsLoaded, failed: projectsFailed } = useDelayReport();
  const { directions: allDirections } = useDirectionStore();
  const { divisions: allDivisions } = useDivisionStore();
  const directionMap = useMemo(() => new Map(allDirections.map(d => [d.id, d.abbreviation])), [allDirections]);
  const divisionMap = useMemo(() => new Map(allDivisions.map(d => [d.id, d.abbreviation])), [allDivisions]);

  // The filters live in the URL (?direction=&ao=&statut=): back from a dossier, a refresh or a printed link keeps them
  const {
    values: filters,
    applied,
    appliedKey,
    setFilter,
    setFilters,
    reset: resetFilters,
    activeCount,
    isFiltered,
  } = useUrlFilters({ params: REPORT_FILTER_PARAMS, text: REPORT_TEXT_FILTERS });
  const directionFilter = applied.directionId;
  const daoFilter = applied.daoId;
  const statusFilter = applied.status;
  // A new direction clears the appel d'offres, which belongs to the old one, in the same navigation
  const setDirectionFilter = (value: string) => setFilters({ directionId: value, divisionId: ANY, daoId: ANY });
  const setDivisionFilter = (value: string) => setFilters({ divisionId: value, daoId: ANY });

  const projectsWithLaunchDate = useMemo(() => {
    const filtered = projects.filter(p => !!getProjectLaunchDateInfo(launchDateSource(p)).launchDate);
    return filtered;
  }, [projects]);

  const directionsForFilter = useMemo(() => {
    const usedDirectionIds = new Set(projectsWithLaunchDate.map(p => p.directionId));
    return allDirections.filter(d => usedDirectionIds.has(d.id));
  }, [projectsWithLaunchDate, allDirections]);

  // Divisions of the chosen direction that have a report, plus the one the URL asks for
  const divisionsForFilter = useMemo(() => {
    const used = new Set(
      projectsWithLaunchDate
        .filter(p => directionFilter === ANY || p.directionId === directionFilter)
        .map(p => p.divisionId)
    );
    return allDivisions.filter(d => used.has(d.id) || d.id === applied.divisionId);
  }, [projectsWithLaunchDate, allDivisions, directionFilter, applied.divisionId]);

  // The AO select follows the direction and the division, so no combination ends in an empty report
  const availableDaos = useMemo(() => {
    const filtered = projectsWithLaunchDate.filter(
      p =>
        (directionFilter === ANY || p.directionId === directionFilter) &&
        (applied.divisionId === ANY || p.divisionId === applied.divisionId)
    );
    const ids = Array.from(new Set(filtered.map(p => p.id).filter((id): id is string => !!id)));
    return ids;
  }, [projectsWithLaunchDate, directionFilter, applied.divisionId]);

  const daoMap = useMemo(() => new Map(projectsWithLaunchDate.map(p => [p.id, p.name])), [projectsWithLaunchDate]);

  // Build structured report data with AO + Market separation
  const daoReports: DaoReport[] = useMemo(() => {
    return projectsWithLaunchDate
      .map(project => {
        const { launchDate, fromCeValidation } = getProjectLaunchDateInfo(launchDateSource(project));
        if (!launchDate) return null;
        const totalBudget = project.estimatedBudget;
        const dates = calculateTimelineDates(launchDate, totalBudget, 0);

        // AO-level milestones - use processTimelineSteps for delay cascading
        const aoInitialSteps: TimelineMilestone[] = [
          {
            label: 'Date d’ouverture',
            plannedDate: dates.dateOuverture,
            actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP['Date d’ouverture']),
          },
          {
            label: 'Date d’achèvement',
            plannedDate: dates.dateAchevement,
            actualDate: findEventDateForAo(project.history, AO_MILESTONE_ACTION_MAP['Date d’achèvement']),
          },
        ];

        // Process AO milestones with delay cascading
        const { items: processedAoMilestones, finalDelay: aoDelay } = processTimelineSteps(aoInitialSteps, 0);
        const aoMilestones: MilestoneItem[] = processedAoMilestones.map(m => ({
          label: m.label,
          plannedDate: m.plannedDate,
          originalDate: m.originalDate,
          actualDate: m.actualDate,
          delay: m.delay ?? null,
        }));

        // Market-level timelines
        // the server sends only the markets that are not closed
        const markets = project.markets;
        const marketTimelines: MarketTimeline[] = markets.map((market, idx) => {
          const marketId = market.id || '';
          // The awarded bids of the market's lots (for display and visa calculation), summed by the server
          const marketAmount = market.awardedAmount;
          // Use awarded amount for timeline calculation (visa requirement based on actual contract value)
          const marketDates = calculateTimelineDates(launchDate, totalBudget, marketAmount);

          const marketInitialSteps: TimelineMilestone[] = [
            {
              label: 'Date d’approbation',
              plannedDate: marketDates.dateApprobation,
              actualDate: findEventDateForMarket(
                project.history,
                MARKET_MILESTONE_ACTION_MAP['Date d’approbation'],
                marketId
              ),
            },
            // Only include visa if required
            ...(marketDates.dateVisa
              ? [
                  {
                    label: 'Date de visa',
                    plannedDate: marketDates.dateVisa,
                    actualDate: findEventDateForMarket(
                      project.history,
                      MARKET_MILESTONE_ACTION_MAP['Date de visa'],
                      marketId
                    ),
                  },
                ]
              : []),
            {
              label: 'Date de notification d’approbation',
              plannedDate: marketDates.dateNotification,
              actualDate: findEventDateForMarket(
                project.history,
                MARKET_MILESTONE_ACTION_MAP['Date de notification d’approbation'],
                marketId
              ),
            },
            {
              label: 'Date d’enregistrement du marché',
              plannedDate: marketDates.dateEnregistrement,
              actualDate: findEventDateForMarket(
                project.history,
                MARKET_MILESTONE_ACTION_MAP['Date d’enregistrement du marché'],
                marketId
              ),
            },
            {
              label: 'Date de commencement des travaux',
              plannedDate: marketDates.dateCommencement,
              actualDate: findEventDateForMarket(
                project.history,
                MARKET_MILESTONE_ACTION_MAP['Date de commencement des travaux'],
                marketId
              ),
            },
          ];

          // Process market milestones with delay cascading - start with AO's final delay
          const { items: processedMarketMilestones } = processTimelineSteps(marketInitialSteps, aoDelay);
          const milestones: MilestoneItem[] = processedMarketMilestones.map(m => ({
            label: m.label,
            plannedDate: m.plannedDate,
            originalDate: m.originalDate,
            actualDate: m.actualDate,
            delay: m.delay ?? null,
          }));

          return {
            market,
            reference: market.reference || `Marché ${idx + 1}`,
            amount: marketAmount,
            milestones,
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
          marketTimelines,
        };
      })
      .filter((r): r is DaoReport => r !== null);
  }, [projectsWithLaunchDate, directionMap, divisionMap]);

  // Planning is annual: the years of the launch dates, plus the one the URL asks for
  const launchYears = useMemo(() => {
    const years = new Set(daoReports.map(r => String(r.launchDate.getFullYear())));
    if (applied.launchYear !== ANY) years.add(applied.launchYear);
    return [...years].sort();
  }, [daoReports, applied.launchYear]);

  // Filter the reports
  const filteredReports = useMemo(() => {
    const words = searchWords(applied.search);
    const filtered = daoReports.filter(report => {
      if (directionFilter !== ANY && report.project.directionId !== directionFilter) return false;
      if (applied.divisionId !== ANY && report.project.divisionId !== applied.divisionId) return false;
      if (daoFilter !== ANY && report.project.id !== daoFilter) return false;
      if (applied.launchYear !== ANY && String(report.launchDate.getFullYear()) !== applied.launchYear) return false;
      if (!matchesSearch(words, [report.project.name, report.project.reference])) return false;

      // A report is kept when at least one of its milestones has the chosen status (as its badge shows it)
      if (statusFilter !== 'all') {
        const today = new Date();
        const allMilestones = [...report.aoMilestones, ...report.marketTimelines.flatMap(mt => mt.milestones)];
        if (!allMilestones.some(m => milestoneStatus(m, today) === statusFilter)) return false;
      }

      return true;
    });
    return filtered;
  }, [daoReports, directionFilter, daoFilter, statusFilter, applied.divisionId, applied.launchYear, applied.search]);

  // Paging is over appels d'offres (a DAO's rows stay together); the KPIs above cover every filtered report
  const { page, pageSize, setPage, setPageSize } = useUrlPaging(
    appliedKey,
    projectsLoaded ? filteredReports.length : null
  );
  const pageReports = useMemo(() => paginate(filteredReports, page, pageSize), [filteredReports, page, pageSize]);

  // KPI calculations
  const kpiData = useMemo(() => {
    const allMilestones = filteredReports.flatMap(r => [
      ...r.aoMilestones,
      ...r.marketTimelines.flatMap(mt => mt.milestones),
    ]);

    const completedMilestones = allMilestones.filter(m => m.actualDate !== null);
    const delayedMilestones = completedMilestones.filter(m => m.delay !== null && m.delay > 0);

    const totalDelay = delayedMilestones.reduce((acc, m) => acc + (m.delay || 0), 0);
    const averageDelay =
      delayedMilestones.length > 0 ? (totalDelay / delayedMilestones.length).toFixed(1).replace(/\.0$/, '') : '0';

    const onTimeCount = completedMilestones.filter(m => m.delay !== null && m.delay <= 0).length;
    const onTimeRate =
      completedMilestones.length > 0 ? ((onTimeCount / completedMilestones.length) * 100).toFixed(0) : '100';

    return {
      totalAnalyzed: completedMilestones.length,
      averageDelay: `${averageDelay} jours`,
      onTimeRate: `${onTimeRate}%`,
    };
  }, [filteredReports]);

  const getDelayBadge = (delay: number | null, plannedDate: Date | null, actualDate: Date | null) => {
    if (plannedDate === null) return <Badge variant="outline">Non requis</Badge>;

    if (actualDate) {
      // Milestone is completed
      if (delay === null) return <Badge variant="secondary">Terminé</Badge>; // Should not happen if actualDate is set, but for safety
      if (delay < 0) return <Badge variant="success">{`${Math.abs(delay)} j d’avance`}</Badge>;
      if (delay === 0) return <Badge variant="success">À temps</Badge>;
      if (delay > 0 && delay <= 7) return <Badge variant="warning">{`${delay} j de retard`}</Badge>;
      return <Badge variant="destructive">{`${delay} j de retard`}</Badge>;
    }

    // Milestone is pending
    const today = new Date();
    const diff = differenceInDays(plannedDate, today);

    if (diff < 0) {
      return <Badge variant="destructive">{`En retard de ${Math.abs(diff)} j`}</Badge>;
    }
    if (diff === 0) {
      return <Badge variant="warning">Aujourd’hui</Badge>;
    }
    return <Badge variant="outline">{`Dans ${diff} j`}</Badge>;
  };

  // Until the projects are loaded the figures would read 0 and the table would be empty: show the page's skeleton
  if (!projectsLoaded && !projectsFailed) {
    return <ReportsPageSkeleton />;
  }

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Rapport sur les délais des jalons"
        description="Respect des délais entre les dates prévues et réelles des étapes clés du cycle de vie des appels d’offres."
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          title="Jalons analysés"
          value={kpiData.totalAnalyzed}
          icon={ListChecks}
          description="Nombre total de jalons avec une date réelle."
        />
        <KpiCard
          title="Retard moyen"
          value={kpiData.averageDelay}
          icon={Clock}
          description="Retard moyen pour les jalons terminés en retard."
        />
        <KpiCard
          title="Taux de respect des délais"
          value={kpiData.onTimeRate}
          icon={Percent}
          description="Pourcentage des jalons terminés à temps ou en avance."
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Analyse détaillée par appel d’offres</CardTitle>
          <CardDescription>
            Filtrez et triez les données pour identifier les goulots d’étranglement et les performances par appel
            d’offres.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FilterBar
            label="Filtrer le rapport"
            activeCount={activeCount}
            onReset={resetFilters}
            className="no-print md:flex-wrap"
          >
            <div className="grid gap-2 md:w-64">
              <Label htmlFor="report-search">Recherche</Label>
              <Input
                id="report-search"
                type="search"
                placeholder="Titre ou référence…"
                value={filters.search}
                onChange={e => setFilter('search', e.target.value)}
              />
            </div>
            <div className="grid gap-2 md:w-56">
              <Label htmlFor="direction-filter">Direction</Label>
              <Select value={filters.directionId} onValueChange={setDirectionFilter}>
                <SelectTrigger id="direction-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les directions</SelectItem>
                  {directionsForFilter.map(d => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {(divisionsForFilter.length > 1 || filters.divisionId !== ANY) && (
              <div className="grid gap-2 md:w-48">
                <Label htmlFor="division-filter">Division</Label>
                <Select value={filters.divisionId} onValueChange={setDivisionFilter}>
                  <SelectTrigger id="division-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les divisions</SelectItem>
                    {divisionsForFilter.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.abbreviation || d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2 md:w-72">
              <Label htmlFor="dao-filter">Appel d’offres</Label>
              {/* Up to thousands of options on the full data: searchable, and mounted in batches */}
              <SearchableSelect
                id="dao-filter"
                value={filters.daoId}
                onChange={value => setFilter('daoId', value)}
                disabled={availableDaos.length === 0 && filters.daoId === ANY}
                options={availableDaos.map(id => ({ value: id, label: daoMap.get(id) || id }))}
                leading={{ value: ANY, label: 'Tous les appels d’offres' }}
                searchPlaceholder="Rechercher un appel d’offres…"
              />
            </div>
            <div className="grid gap-2 md:w-44">
              <Label htmlFor="year-filter">Année de lancement</Label>
              <Select value={filters.launchYear} onValueChange={value => setFilter('launchYear', value)}>
                <SelectTrigger id="year-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les années</SelectItem>
                  {launchYears.map(y => (
                    <SelectItem key={y} value={y}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 md:w-56">
              <Label htmlFor="status-filter">Avec un jalon</Label>
              <Select value={filters.status} onValueChange={value => setFilter('status', value)}>
                <SelectTrigger id="status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {STATUS_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" className="md:ml-auto" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Imprimer
            </Button>
          </FilterBar>
          {isFiltered && projectsLoaded && <ResultCount total={filteredReports.length} className="no-print" />}

          {/* Flat Report Table with Hierarchical Structure */}
          {/* The same frame and header style as the other DAO tables (no grey, bold header of its own); the
              border sits on the scroll container, so on a phone the table scrolls inside it instead of being cut */}
          <Table containerClassName="rounded-md border" scrollLabel="Analyse détaillée par appel d’offres">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-1/5 min-w-56">Appel d’offres</TableHead>
                  <TableHead className="w-1/6">Section</TableHead>
                  <TableHead className="w-1/5 min-w-40">Étape jalon</TableHead>
                  <TableHead className="w-1/12 whitespace-nowrap">Date prévue</TableHead>
                  <TableHead className="w-1/12 whitespace-nowrap">Date réelle</TableHead>
                  <TableHead className="text-right">Respect du délai</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageReports.length > 0 ? (
                  pageReports.map((report, reportIdx) => {
                    // Calculate total rows for this DAO (AO + all markets)
                    const totalMilestones =
                      report.aoMilestones.length +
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
                            // one band per DAO, kept on hover so the rows of one DAO never look split
                            reportIdx % 2 === 0 ? 'hover:bg-transparent' : 'bg-muted-subtle hover:bg-muted-subtle'
                          )}
                        >
                          {isFirstOfDao && (
                            <TableCell rowSpan={totalMilestones} className="align-top border-r font-medium">
                              <div className="space-y-2">
                                <TransitionLink
                                  href={`/dao/${report.project.id}`}
                                  className="text-primary-text hover:underline font-semibold"
                                >
                                  {report.project.name}
                                </TransitionLink>
                                <div className="text-xs text-muted-foreground space-y-1">
                                  <p className="flex items-center gap-2 font-medium text-foreground">
                                    <Hash className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    {report.project.reference ? (
                                      <span className="font-mono">{report.project.reference}</span>
                                    ) : (
                                      <span className="font-normal text-muted-foreground">Référence non définie</span>
                                    )}
                                  </p>
                                  <p className="flex items-center gap-2 font-medium text-foreground">
                                    <Coins className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    <span className="tabular-nums">{formatMAD(report.project.estimatedBudget)}</span>
                                  </p>
                                  <p>
                                    <OrgUnit direction={report.direction} division={report.division} /> ·{' '}
                                    {report.project.lotCount > 1
                                      ? `${report.project.lotCount} lots`
                                      : `${report.project.lotCount} lot`}
                                  </p>
                                  {report.project.expectedLaunchDate && (
                                    <p>
                                      Lancement prévu :{' '}
                                      {formatDateTime(report.project.expectedLaunchDate, 'd MMMM yyyy', false)}
                                    </p>
                                  )}
                                  {report.fromCeValidation && (
                                    <p>Validation CE : {formatDateTime(report.launchDate, 'd MMMM yyyy')}</p>
                                  )}
                                  {report.marketTimelines.length > 0 && (
                                    <p>
                                      {report.marketTimelines.length === 1
                                        ? '1 marché actif'
                                        : `${report.marketTimelines.length} marchés actifs`}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                          )}
                          {isFirstOfSection && (
                            <TableCell rowSpan={report.aoMilestones.length} className="align-top border-r">
                              <div className="flex items-center gap-2">
                                <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                                <span className="font-medium text-sm">Appel d’offres</span>
                              </div>
                            </TableCell>
                          )}
                          <TableCell className="text-sm">{m.label}</TableCell>
                          <TableCell className="text-sm">
                            {m.plannedDate ? (
                              <div className="flex flex-col">
                                <span className="whitespace-nowrap">
                                  {formatDateTime(m.plannedDate, 'd MMMM yyyy')}
                                </span>
                                {/* {m.originalDate && m.plannedDate.getTime() !== m.originalDate.getTime() && (
                                                                    <span className="text-xs text-muted-foreground line-through">
                                                                        {formatDateTime(m.originalDate, 'd MMM')}
                                                                    </span>
                                                                )} */}
                              </div>
                            ) : (
                              <Badge variant="outline">Non requis</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap">
                            {m.actualDate ? (
                              formatDateTime(m.actualDate, 'd MMMM yyyy')
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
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
                              reportIdx % 2 === 0 ? 'hover:bg-transparent' : 'bg-muted-subtle hover:bg-muted-subtle',
                              isFirstOfSection && 'border-t-2 border-t-primary-border'
                            )}
                          >
                            {isFirstOfSection && (
                              <TableCell rowSpan={mt.milestones.length} className="align-top border-r">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <Package className="size-4 text-muted-foreground" aria-hidden="true" />
                                    <span className="font-medium text-sm">{mt.reference}</span>
                                  </div>
                                  <p className="text-xs text-muted-foreground">{formatMAD(mt.amount)}</p>
                                </div>
                              </TableCell>
                            )}
                            <TableCell className="text-sm">{m.label}</TableCell>
                            <TableCell className="text-sm">
                              {m.plannedDate ? (
                                <div className="flex flex-col">
                                  <span className="whitespace-nowrap">
                                    {formatDateTime(m.plannedDate, 'd MMMM yyyy')}
                                  </span>
                                  {/* {m.originalDate && m.plannedDate.getTime() !== m.originalDate.getTime() && (
                                                                        <span className="text-xs text-muted-foreground line-through">
                                                                            {formatDateTime(m.originalDate, 'd MMM')}
                                                                        </span>
                                                                    )} */}
                                </div>
                              ) : (
                                <Badge variant="outline">Non requis</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-sm whitespace-nowrap">
                              {m.actualDate ? (
                                formatDateTime(m.actualDate, 'd MMMM yyyy')
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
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
                        // a visual gap only: hidden from screen readers, which would announce an empty row
                        <TableRow
                          key={`separator-${report.project.id}`}
                          aria-hidden="true"
                          className="h-2 bg-muted-subtle hover:bg-muted-subtle"
                        >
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
                        <FileText className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                        <p className="text-muted-foreground">
                          {isFiltered
                            ? 'Aucun appel d’offres ne correspond aux filtres sélectionnés.'
                            : 'Aucun appel d’offres n’a encore de date de lancement.'}
                        </p>
                        {isFiltered && (
                          <Button variant="outline" size="sm" onClick={resetFilters} className="no-print">
                            Réinitialiser les filtres
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
          </Table>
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
