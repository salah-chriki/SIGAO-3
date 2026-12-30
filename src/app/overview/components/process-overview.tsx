'use client';

import { Fragment, useEffect, useMemo, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download } from 'lucide-react';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useProjectStore } from '@/stores/project-store';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import {
  OVERVIEW_PHASES,
  buildOverview,
  daosHref,
  launchYearOf,
  withoutEmptyDivisions,
  type OverviewFilters,
  type SortConfig,
  type SortKey,
} from '@/lib/process-overview';
import { ANY, useUrlFilters } from '@/hooks/use-url-filters';
import { Card, CardContent } from '@/components/ui/card';
import { ProcessTableSkeleton } from '@/components/ui/loading-skeletons';
import { LoadError } from '@/components/shared/load-error';
import { FilterBar, NoResults } from '@/components/shared/list-filters';
import { TransitionLink } from '@/components/shared/transition-link';
import { RowChevron } from '@/components/shared/row-link';
import { LinkRow } from '@/components/shared/dao-table-cells';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { useUrlParam } from '@/hooks/use-url-param';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/ui/empty-state';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { exportToCSV, exportToExcel, type ExportRow } from '@/lib/export-utils';
import { BrandLogo } from '@/components/shared/brand-logo';
import { PAGE_STACK } from '@/lib/page-frames';

type ProcessOverviewProps = {
  description: string;
  exportFileName: string;
};

/** Each filter's URL parameter, the same names as /daos where they mean the same thing */
const OVERVIEW_FILTER_PARAMS = {
  directionId: 'direction',
  divisionId: 'division',
  phase: 'phase',
  launchYear: 'annee',
  projectMaster: 'projet',
} as const;

/**
 * The direction and division columns stay in view while the stage columns scroll sideways (12 of them overflow a
 * laptop screen), from md up: on a phone, two pinned columns would leave room for barely one count.
 */
const PIN_DIRECTION = 'md:sticky md:left-0 md:z-10 md:w-28 md:min-w-28';
// Pinned cells need an opaque background (muted-subtle is translucent: the counts scrolling under would show through)
const PIN_DIVISION =
  'md:sticky md:left-28 md:z-10 md:after:absolute md:after:inset-y-0 md:after:right-0 md:after:w-px md:after:bg-border';

/** The table's order in the URL: ?tri=total, ?tri=-total */
const SORT_KEYS: readonly SortKey[] = ['direction', 'division', 'total', ...OVERVIEW_PHASES.flatMap(p => p.stages)];
function sortOf(value: string): SortConfig {
  const key = SORT_KEYS.find(k => k === value.replace(/^-/, ''));
  return key ? { key, direction: value.startsWith('-') ? 'desc' : 'asc' } : { key: 'direction', direction: 'asc' };
}

/** ?divisions=toutes: those without a dossier too */
const DIVISION_VIEWS: readonly ('actives' | 'toutes')[] = ['actives', 'toutes'];

/** Directions shown before « Afficher plus » */
const DIRECTIONS_SHOWN = 6;

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** A sortable column header: a real button (keyboard, screen readers) and the direction shown. */
function SortableHeader({
  sortKey,
  sortConfig,
  onSort,
  children,
  className,
  rowSpan,
}: {
  sortKey: SortKey;
  sortConfig: SortConfig;
  onSort: (key: SortKey) => void;
  children: ReactNode;
  className?: string;
  rowSpan?: number;
}) {
  const sorted = sortConfig.key === sortKey;
  const Icon = !sorted ? ArrowUpDown : sortConfig.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead
      rowSpan={rowSpan}
      aria-sort={sorted ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('whitespace-nowrap', className)}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="-mx-2 inline-flex items-center gap-1 rounded-sm px-2 py-1 font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
        <Icon className={cn('h-4 w-4', !sorted && 'text-muted-foreground')} aria-hidden="true" />
      </button>
    </TableHead>
  );
}

/**
 * A count: a dash for none (a count is not a status, so no colour), otherwise a link to the dossiers it counts in the
 * « Appels d’offres » list, with the same filters. `label` says what is counted, for screen readers and the tooltip.
 */
function CountCell({
  count,
  href,
  label,
  strong,
}: {
  count: number;
  href: string | null;
  label: string;
  strong?: boolean;
}) {
  if (count === 0) {
    return (
      <span className="text-muted-foreground">
        —<span className="sr-only">aucun dossier</span>
      </span>
    );
  }
  const text = <span className={cn('tabular-nums', strong && 'font-semibold')}>{count}</span>;
  if (!href) return text;
  const description = `${plural(count, 'dossier')} ${label} : voir la liste`;
  return (
    <TransitionLink
      href={href}
      title={description}
      aria-label={description}
      className="inline-flex min-h-6 min-w-6 items-center justify-end rounded-sm text-primary-text underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {text}
    </TransitionLink>
  );
}

export function ProcessOverview({ description, exportFileName }: ProcessOverviewProps) {
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const { summaryProjects, fetchSummary, _summaryHydrated, _summaryError } = useProjectStore();
  const { toast } = useToast();

  // The filters live in the URL, like /daos: a refresh, the back button or a shared link shows the same table
  const { applied, setFilter, setFilters, reset, activeCount, isFiltered } = useUrlFilters({
    params: OVERVIEW_FILTER_PARAMS,
    local: true,
  });
  const filters: OverviewFilters = applied;
  const [sortValue, setSortValue] = useUrlParam<string>('tri', 'direction');
  const sortConfig = useMemo(() => sortOf(sortValue), [sortValue]);
  // Most divisions have no dossier at a given time: their rows of dashes buried the ones that matter. Hidden by
  // default; the switch brings them back, and the export always has every division of the filtered scope.
  const [divisionsShown, setDivisionsShown] = useUrlParam('divisions', 'actives', { allowed: DIVISION_VIEWS });
  const onlyActive = divisionsShown === 'actives';
  const setOnlyActive = (only: boolean) => setDivisionsShown(only ? 'actives' : 'toutes');

  useEffect(() => {
    if (!_summaryHydrated) fetchSummary();
  }, [fetchSummary, _summaryHydrated]);

  const availableDirections = useMemo(() => directions.filter(d => d.id !== 'dir-admin'), [directions]);
  const divisionsInScope = useMemo(
    () =>
      divisions.filter(
        d =>
          availableDirections.some(dir => dir.id === d.directionId) &&
          (filters.directionId === ANY || d.directionId === filters.directionId)
      ),
    [divisions, availableDirections, filters.directionId]
  );
  const directionAbbreviation = useMemo(
    () => new Map(availableDirections.map(d => [d.id, d.abbreviation])),
    [availableDirections]
  );
  const divisionOptions = useMemo(
    () =>
      divisionsInScope
        .map(d => ({
          value: d.id,
          // with every direction listed, the direction tells two divisions of the same name apart
          label:
            filters.directionId === ANY
              ? `${d.abbreviation} · ${directionAbbreviation.get(d.directionId) ?? ''}`
              : `${d.abbreviation} — ${d.name}`,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [divisionsInScope, filters.directionId, directionAbbreviation]
  );

  // The years and projects that have dossiers (and the one in the URL, so a shared link still shows its choice)
  const yearOptions = useMemo(() => {
    const years = new Set(summaryProjects.map(launchYearOf).filter((y): y is string => !!y));
    if (filters.launchYear !== ANY) years.add(filters.launchYear);
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [summaryProjects, filters.launchYear]);
  const projectOptions = useMemo(() => {
    const projects = new Map<string, string>();
    for (const p of summaryProjects) if (p.projectMaster) projects.set(p.projectMaster.id, p.projectMaster.title);
    return [...projects]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }, [summaryProjects]);

  const overview = useMemo(
    () =>
      buildOverview({
        projects: summaryProjects,
        directions: availableDirections,
        divisions,
        filters,
        sort: sortConfig,
      }),
    [summaryProjects, availableDirections, divisions, filters, sortConfig]
  );
  const visibleGroups = useMemo(
    () => (onlyActive ? withoutEmptyDivisions(overview.groups) : overview.groups),
    [overview.groups, onlyActive]
  );
  const {
    visible: shownGroups,
    remaining,
    more,
  } = useShowMore(visibleGroups, DIRECTIONS_SHOWN, JSON.stringify([filters, onlyActive]));
  const { stages } = overview;
  const allDivisionCount = overview.groups.reduce((sum, g) => sum + g.divisions.length, 0);
  const shownDivisionCount = visibleGroups.reduce((sum, g) => sum + g.divisions.length, 0);
  const hiddenDivisionCount = allDivisionCount - shownDivisionCount;
  // The stage header groups the columns by phase; one phase chosen, its stages are the only columns
  const phaseGroups = OVERVIEW_PHASES.filter(phase => phase.stages.some(stage => stages.includes(stage)));

  const requestSort = (key: SortKey) => {
    // a count reads best largest first; a name, A to Z
    const firstDirection = key === 'direction' || key === 'division' ? 'asc' : 'desc';
    const next = sortConfig.key !== key ? firstDirection : sortConfig.direction === 'asc' ? 'desc' : 'asc';
    setSortValue(`${next === 'desc' ? '-' : ''}${key}`);
  };

  const exportRows = (): ExportRow[] =>
    overview.groups.flatMap(group =>
      group.divisions.map(division => {
        const row: ExportRow = {
          Direction: group.abbreviation,
          Division: division.abbreviation,
          Dossiers: division.total,
        };
        for (const stage of stages) row[STAGE_DISPLAY_NAMES[stage]] = division.counts[stage];
        return row;
      })
    );
  const handleExport = async (format: 'csv' | 'excel') => {
    const label = format === 'csv' ? 'CSV' : 'Excel';
    try {
      await (format === 'csv' ? exportToCSV : exportToExcel)(exportRows(), exportFileName);
      toast({ title: 'Export réussi', description: `Les données ont été exportées au format ${label}.` });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Erreur d’export',
        description: `Impossible d’exporter les données au format ${label}.`,
      });
    }
  };

  const loaded = _summaryHydrated;
  const nothingAtAll = loaded && summaryProjects.length === 0;

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Suivi des processus"
        description={description}
        actions={
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={!loaded || allDivisionCount === 0}>
                <Download aria-hidden="true" />
                Exporter
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel className="font-normal text-muted-foreground">
                {isFiltered ? 'Le périmètre filtré' : 'Tout le périmètre'} : {plural(allDivisionCount, 'division')},
                sans dossier comprises
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => void handleExport('excel')}>
                <BrandLogo brand="excel" />
                .xlsx
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleExport('csv')}>CSV (.csv)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <Card>
        <CardContent>
          <FilterBar
            label="Filtrer le suivi des processus"
            activeCount={activeCount}
            onReset={reset}
            collapseOnPhone
            count={
              loaded &&
              !nothingAtAll && (
                <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                  {plural(overview.total, 'dossier')} dans {plural(shownDivisionCount, 'division')}
                  {onlyActive && hiddenDivisionCount > 0 && (
                    <>
                      {' · '}
                      {plural(hiddenDivisionCount, 'division')} sans dossier masquée{hiddenDivisionCount > 1 ? 's' : ''}
                    </>
                  )}
                </p>
              )
            }
            trailing={
              loaded &&
              !nothingAtAll && (
                <div className="flex min-h-8 items-center gap-3">
                  <Switch id="only-active-divisions" checked={onlyActive} onCheckedChange={setOnlyActive} />
                  <Label htmlFor="only-active-divisions">Masquer les divisions sans dossier</Label>
                </div>
              )
            }
          >
            <div className="space-y-2">
              <Label htmlFor="direction-filter">Direction</Label>
              <Select
                value={filters.directionId}
                onValueChange={value => {
                  // a division of another direction would leave the table empty
                  const keepsDivision = divisions.some(d => d.id === filters.divisionId && d.directionId === value);
                  setFilters({
                    directionId: value,
                    divisionId: value === ANY || keepsDivision ? filters.divisionId : ANY,
                  });
                }}
              >
                <SelectTrigger id="direction-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Toutes les directions</SelectItem>
                  {availableDirections.map(direction => (
                    <SelectItem key={direction.id} value={direction.id}>
                      {direction.abbreviation} — {direction.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="division-filter">Division</Label>
              <SearchableSelect
                id="division-filter"
                value={filters.divisionId}
                onChange={value => setFilter('divisionId', value)}
                leading={{ value: ANY, label: 'Toutes les divisions' }}
                options={divisionOptions}
                searchPlaceholder="Rechercher une division…"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phase-filter">Phase</Label>
              <Select value={filters.phase} onValueChange={value => setFilter('phase', value)}>
                <SelectTrigger id="phase-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Toutes les phases</SelectItem>
                  {OVERVIEW_PHASES.map(phase => (
                    <SelectItem key={phase.value} value={phase.value}>
                      {phase.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="year-filter">Lancement prévu</Label>
              <Select value={filters.launchYear} onValueChange={value => setFilter('launchYear', value)}>
                <SelectTrigger id="year-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ANY}>Toutes les années</SelectItem>
                  {yearOptions.map(year => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="project-filter">Projet</Label>
              <SearchableSelect
                id="project-filter"
                value={filters.projectMaster}
                onChange={value => setFilter('projectMaster', value)}
                leading={{ value: ANY, label: 'Tous les projets' }}
                options={projectOptions}
                searchPlaceholder="Rechercher un projet…"
              />
            </div>
          </FilterBar>

          {/* Until the summary answers every count would read 0: rows of placeholders instead, then the table */}
          {_summaryError && !loaded ? (
            <LoadError title="Le suivi des processus n’a pas pu être chargé" onRetry={() => fetchSummary()} />
          ) : !loaded ? (
            <ProcessTableSkeleton />
          ) : nothingAtAll ? (
            <EmptyState
              title="Aucun dossier pour le moment"
              description="Aucune division n’a d’appel d’offres dans votre périmètre."
            />
          ) : (
            <>
              {visibleGroups.length === 0 ? (
                isFiltered ? (
                  <NoResults
                    filtered
                    onReset={reset}
                    emptyTitle="Aucun dossier"
                    noMatchDescription="Aucune division n’a de dossier correspondant à ces filtres."
                  />
                ) : (
                  <EmptyState
                    title="Aucun dossier dans ces divisions"
                    action={
                      <Button variant="outline" size="sm" onClick={() => setOnlyActive(false)}>
                        Afficher toutes les divisions
                      </Button>
                    }
                  />
                )
              ) : (
                <>
                  <Table containerClassName="rounded-md border" scrollLabel="Dossiers par direction, division et étape">
                    <TableHeader>
                      <TableRow>
                        <SortableHeader
                          rowSpan={2}
                          sortConfig={sortConfig}
                          onSort={requestSort}
                          sortKey="direction"
                          className={cn(PIN_DIRECTION, 'bg-card')}
                        >
                          Direction
                        </SortableHeader>
                        <SortableHeader
                          rowSpan={2}
                          sortConfig={sortConfig}
                          onSort={requestSort}
                          sortKey="division"
                          className={cn(PIN_DIVISION, 'bg-card')}
                        >
                          Division
                        </SortableHeader>
                        <SortableHeader
                          rowSpan={2}
                          sortConfig={sortConfig}
                          onSort={requestSort}
                          sortKey="total"
                          className="border-r text-right"
                        >
                          Dossiers
                        </SortableHeader>
                        {phaseGroups.map(phase => (
                          <TableHead
                            key={phase.value}
                            scope="colgroup"
                            colSpan={phase.stages.filter(s => stages.includes(s)).length}
                            className="h-9 border-b border-r text-center text-xs font-semibold text-muted-foreground last:border-r-0"
                          >
                            {phase.label}
                          </TableHead>
                        ))}
                      </TableRow>
                      <TableRow>
                        {stages.map((stage, index) => {
                          const lastOfPhase = phaseGroups.some(p => p.stages[p.stages.length - 1] === stage);
                          return (
                            <SortableHeader
                              key={stage}
                              sortConfig={sortConfig}
                              onSort={requestSort}
                              sortKey={stage}
                              className={cn('text-right', lastOfPhase && index < stages.length - 1 && 'border-r')}
                            >
                              {STAGE_DISPLAY_NAMES[stage]}
                            </SortableHeader>
                          );
                        })}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {shownGroups.map(group => (
                        <Fragment key={group.id}>
                          {group.divisions.map((division, divisionIndex) => (
                            <LinkRow
                              key={division.id}
                              href={
                                division.total > 0
                                  ? daosHref({ filters, directionId: group.id, divisionId: division.id })
                                  : null
                              }
                              className="group hover:bg-muted"
                            >
                              {divisionIndex === 0 && (
                                <TableHead
                                  scope="rowgroup"
                                  data-row-ignore
                                  rowSpan={group.divisions.length}
                                  className={cn(
                                    PIN_DIRECTION,
                                    'cursor-auto bg-muted align-top font-semibold text-foreground'
                                  )}
                                >
                                  <abbr title={group.name} className="no-underline">
                                    {group.abbreviation}
                                  </abbr>
                                  <span className="block text-xs font-normal text-muted-foreground">
                                    {plural(group.total, 'dossier')}
                                  </span>
                                </TableHead>
                              )}
                              <TableHead
                                scope="row"
                                className={cn(PIN_DIVISION, 'bg-card font-normal text-foreground group-hover:bg-muted')}
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <abbr title={division.name} className="no-underline">
                                    {division.abbreviation}
                                  </abbr>
                                  {division.total > 0 && daosHref({ filters }) && <RowChevron />}
                                </span>
                              </TableHead>
                              <TableCell className="border-r text-right">
                                <CountCell
                                  strong
                                  count={division.total}
                                  label={`de la division ${division.abbreviation}`}
                                  href={daosHref({ filters, directionId: group.id, divisionId: division.id })}
                                />
                              </TableCell>
                              {stages.map((stage, index) => {
                                const lastOfPhase = phaseGroups.some(p => p.stages[p.stages.length - 1] === stage);
                                return (
                                  <TableCell
                                    key={stage}
                                    className={cn('text-right', lastOfPhase && index < stages.length - 1 && 'border-r')}
                                  >
                                    <CountCell
                                      count={division.counts[stage]}
                                      label={`de la division ${division.abbreviation} à l’étape ${STAGE_DISPLAY_NAMES[stage]}`}
                                      href={daosHref({
                                        filters,
                                        directionId: group.id,
                                        divisionId: division.id,
                                        stage,
                                      })}
                                    />
                                  </TableCell>
                                );
                              })}
                            </LinkRow>
                          ))}
                        </Fragment>
                      ))}
                    </TableBody>
                    <TableFooter className="bg-muted">
                      <TableRow>
                        <TableHead
                          scope="row"
                          colSpan={2}
                          className="bg-muted font-semibold text-foreground md:sticky md:left-0 md:z-10"
                        >
                          Total
                        </TableHead>
                        <TableCell className="border-r text-right">
                          <CountCell strong count={overview.total} label="au total" href={daosHref({ filters })} />
                        </TableCell>
                        {stages.map((stage, index) => {
                          const lastOfPhase = phaseGroups.some(p => p.stages[p.stages.length - 1] === stage);
                          return (
                            <TableCell
                              key={stage}
                              className={cn('text-right', lastOfPhase && index < stages.length - 1 && 'border-r')}
                            >
                              <CountCell
                                count={overview.counts[stage]}
                                label={`à l’étape ${STAGE_DISPLAY_NAMES[stage]}`}
                                href={daosHref({ filters, stage })}
                              />
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    </TableFooter>
                  </Table>
                  <ShowMoreButton remaining={remaining} onClick={more} feminine label="directions" />
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
