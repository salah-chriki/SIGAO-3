import type { Direction } from '@/models/direction';
import type { Division } from '@/models/division';
import type { ProjectSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';
import { STAGES } from '@/lib/organization';
import { PHASES } from '@/lib/lifecycle-phases';

/**
 * The process overview (/overview): dossiers counted per division and stage, grouped by direction. Pure functions, so
 * the counts, the filters and the sort are tested without rendering the table.
 */

/** "No filter" for a select (the same value as use-url-filters' ANY) */
const ANY = 'all';

/** The phases offered in the « Phase » filter: its URL value, the stages it keeps as columns, its /daos stage filter */
export const OVERVIEW_PHASES = PHASES.map((phase, index) => ({
  value: ['preparation', 'passation', 'execution', 'cloture'][index],
  label: phase.title,
  stages: phase.stages,
  /** The /daos « Étape » filter for the whole phase, when it has one (only the phases of SIGAO's circuit) */
  daosFilter: phase.filter?.value,
}));

export type OverviewFilters = {
  directionId: string;
  divisionId: string;
  phase: string;
  launchYear: string;
  projectMaster: string;
};

export type SortKey = 'direction' | 'division' | 'total' | ProjectStage;
export type SortConfig = { key: SortKey; direction: 'asc' | 'desc' };

export type DivisionRow = {
  id: string;
  abbreviation: string;
  name: string;
  counts: Record<ProjectStage, number>;
  /** Dossiers in the stages shown */
  total: number;
};

export type DirectionGroup = {
  id: string;
  abbreviation: string;
  name: string;
  divisions: DivisionRow[];
  counts: Record<ProjectStage, number>;
  total: number;
};

export type Overview = {
  /** The stage columns: every stage, or those of the chosen phase */
  stages: ProjectStage[];
  /** Every division of the filtered scope, those without dossier included (the export has them all) */
  groups: DirectionGroup[];
  /** Per stage over the whole scope, and the grand total */
  counts: Record<ProjectStage, number>;
  total: number;
};

const zeroCounts = () => Object.fromEntries(STAGES.map(stage => [stage, 0])) as Record<ProjectStage, number>;

/** The planned launch year of a dossier, as /daos' « Année » filter reads it (SIGAO-API ProjectService) */
export function launchYearOf(project: ProjectSummary): string | null {
  const date = project.dao?.expectedLaunchDate;
  if (!date) return null;
  const year = new Date(date).getFullYear();
  return Number.isFinite(year) && year > 1 ? String(year) : null;
}

export function stagesOf(phase: string): ProjectStage[] {
  return OVERVIEW_PHASES.find(p => p.value === phase)?.stages ?? STAGES;
}

export function buildOverview({
  projects,
  directions,
  divisions,
  filters,
  sort,
}: {
  projects: ProjectSummary[];
  directions: Direction[];
  divisions: Division[];
  filters: OverviewFilters;
  sort: SortConfig;
}): Overview {
  const stages = stagesOf(filters.phase);
  const shown = new Set<ProjectStage>(stages);

  const perDivision = new Map<string, Record<ProjectStage, number>>();
  for (const project of projects) {
    if (!shown.has(project.stage)) continue;
    if (filters.launchYear !== ANY && launchYearOf(project) !== filters.launchYear) continue;
    if (filters.projectMaster !== ANY && project.projectMaster?.id !== filters.projectMaster) continue;
    let counts = perDivision.get(project.divisionId);
    if (!counts) perDivision.set(project.divisionId, (counts = zeroCounts()));
    counts[project.stage]++;
  }

  const groups: DirectionGroup[] = directions
    .filter(direction => filters.directionId === ANY || direction.id === filters.directionId)
    .map(direction => {
      const rows: DivisionRow[] = divisions
        .filter(division => division.directionId === direction.id)
        .filter(division => filters.divisionId === ANY || division.id === filters.divisionId)
        .map(division => {
          const counts = perDivision.get(division.id) ?? zeroCounts();
          return {
            id: division.id,
            abbreviation: division.abbreviation || division.id,
            name: division.name,
            counts,
            total: stages.reduce((sum, stage) => sum + counts[stage], 0),
          };
        });
      const counts = zeroCounts();
      for (const row of rows) for (const stage of stages) counts[stage] += row.counts[stage];
      return {
        id: direction.id,
        abbreviation: direction.abbreviation || direction.id,
        name: direction.name,
        divisions: rows,
        counts,
        total: rows.reduce((sum, row) => sum + row.total, 0),
      };
    })
    // a division filter keeps only its direction
    .filter(group => group.divisions.length > 0);

  const counts = zeroCounts();
  for (const group of groups) for (const stage of stages) counts[stage] += group.counts[stage];
  return { stages, groups: sortGroups(groups, sort), counts, total: groups.reduce((sum, g) => sum + g.total, 0) };
}

const byName = (a: { abbreviation: string }, b: { abbreviation: string }) =>
  a.abbreviation.localeCompare(b.abbreviation, 'fr', { sensitivity: 'base' });

/**
 * A count column orders the directions by their total for it, and the divisions inside each direction by their own
 * count: the rows read in the order clicked. Ties, and the name columns, go by abbreviation.
 */
export function sortGroups(groups: DirectionGroup[], sort: SortConfig): DirectionGroup[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  const value = (item: DirectionGroup | DivisionRow) =>
    sort.key === 'total' ? item.total : sort.key === 'direction' || sort.key === 'division' ? 0 : item.counts[sort.key];
  const compare = <T extends DirectionGroup | DivisionRow>(a: T, b: T, sortsByName: boolean) =>
    sortsByName ? sign * byName(a, b) : sign * (value(a) - value(b)) || byName(a, b);

  return groups
    .map(group => ({
      ...group,
      divisions: [...group.divisions].sort((a, b) =>
        compare(a, b, sort.key === 'direction' || sort.key === 'division')
      ),
    }))
    .sort((a, b) => (sort.key === 'division' ? byName(a, b) : compare(a, b, sort.key === 'direction')));
}

/** Only the divisions that have a dossier, and the directions left with one */
export function withoutEmptyDivisions(groups: DirectionGroup[]): DirectionGroup[] {
  return groups
    .map(group => ({ ...group, divisions: group.divisions.filter(division => division.total > 0) }))
    .filter(group => group.divisions.length > 0);
}

/**
 * The /daos list behind a count, with the same filters, so a click shows the dossiers counted. Null when /daos cannot
 * filter the same way (the total of a phase it has no filter for), so the number is not a link that shows other rows.
 */
export function daosHref({
  filters,
  directionId,
  divisionId,
  stage,
}: {
  filters: OverviewFilters;
  directionId?: string;
  divisionId?: string;
  /** A stage column; without it, the total of the stages shown */
  stage?: ProjectStage;
}): string | null {
  const query = new URLSearchParams();
  const direction = directionId ?? (filters.directionId !== ANY ? filters.directionId : undefined);
  const division = divisionId ?? (filters.divisionId !== ANY ? filters.divisionId : undefined);
  if (direction) query.set('direction', direction);
  if (division) query.set('division', division);
  if (stage) query.set('etape', stage);
  else if (filters.phase !== ANY) {
    const phaseFilter = OVERVIEW_PHASES.find(p => p.value === filters.phase)?.daosFilter;
    if (!phaseFilter) return null;
    query.set('etape', phaseFilter);
  }
  if (filters.launchYear !== ANY) query.set('annee', filters.launchYear);
  if (filters.projectMaster !== ANY) query.set('projet', filters.projectMaster);
  const search = query.toString();
  return `/daos${search ? `?${search}` : ''}`;
}
