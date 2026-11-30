import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';
import {
  buildOverview,
  daosHref,
  withoutEmptyDivisions,
  type OverviewFilters,
  type SortConfig,
} from '@/lib/process-overview';

const directions = [
  { id: 'dir-daf', name: 'Direction administrative et financière', abbreviation: 'DAF' },
  { id: 'dir-dcp', name: 'Direction du contrôle', abbreviation: 'DCP' },
];
const divisions = [
  { id: 'div-drh', name: 'Ressources humaines', abbreviation: 'DRH', directionId: 'dir-daf' },
  { id: 'div-dbm', name: 'Budget et moyens', abbreviation: 'DBM', directionId: 'dir-daf' },
  { id: 'div-dsi', name: 'Systèmes d’information', abbreviation: 'DSI', directionId: 'dir-daf' },
  { id: 'div-dcv', name: 'Contrôle vétérinaire', abbreviation: 'DCV', directionId: 'dir-dcp' },
];

let next = 0;
function project(
  divisionId: string,
  stage: ProjectStage,
  extra: { year?: number; master?: string } = {}
): ProjectSummary {
  const division = divisions.find(d => d.id === divisionId)!;
  return {
    id: `p${++next}`,
    name: 'Dossier',
    initiatorId: 'u1',
    initiator: { name: 'ST' },
    divisionId,
    directionId: division.directionId,
    stage,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    projectMaster: extra.master ? { id: extra.master, title: extra.master } : undefined,
    dao: {
      estimatedBudget: 0,
      documentsCount: 0,
      lotsCount: 1,
      expectedLaunchDate: extra.year ? `${extra.year}-06-15` : undefined,
    },
  } as ProjectSummary;
}

const ALL: OverviewFilters = {
  directionId: 'all',
  divisionId: 'all',
  phase: 'all',
  launchYear: 'all',
  projectMaster: 'all',
};
const BY_NAME: SortConfig = { key: 'direction', direction: 'asc' };

const projects = [
  project('div-drh', 'ELABORATION', { year: 2026, master: 'pm-a' }),
  project('div-drh', 'EXAMEN_SM', { year: 2026 }),
  project('div-dbm', 'EXAMEN_SM', { year: 2027, master: 'pm-a' }),
  project('div-dbm', 'EXAMEN_SM', { year: 2027 }),
  project('div-dbm', 'TENDERING', { year: 2027 }),
  project('div-dcv', 'EXECUTION', { year: 2025 }),
];

const build = (filters: Partial<OverviewFilters> = {}, sort = BY_NAME) =>
  buildOverview({ projects, directions, divisions, filters: { ...ALL, ...filters }, sort });

describe('buildOverview', () => {
  it('counts each division per stage and totals them per direction and overall', () => {
    const overview = build();
    expect(overview.total).toBe(6);
    const daf = overview.groups.find(g => g.id === 'dir-daf')!;
    expect(daf.total).toBe(5);
    expect(daf.counts.EXAMEN_SM).toBe(3);
    expect(daf.divisions.find(d => d.id === 'div-dbm')!.counts.EXAMEN_SM).toBe(2);
    // every division of the scope is there, those without dossier included (the export has them)
    expect(daf.divisions.map(d => d.id)).toContain('div-dsi');
  });

  it('a phase keeps its stages as the only columns and counts only them', () => {
    const overview = build({ phase: 'passation' });
    expect(overview.stages).toEqual(['TENDERING', 'AWARDING', 'CONTRACTING']);
    expect(overview.total).toBe(1);
  });

  it('filters by planned launch year, project, direction and division', () => {
    expect(build({ launchYear: '2027' }).total).toBe(3);
    expect(build({ projectMaster: 'pm-a' }).total).toBe(2);
    expect(build({ directionId: 'dir-dcp' }).groups.map(g => g.id)).toEqual(['dir-dcp']);
    const one = build({ divisionId: 'div-dbm' });
    expect(one.groups.map(g => g.id)).toEqual(['dir-daf']);
    expect(one.groups[0].divisions.map(d => d.id)).toEqual(['div-dbm']);
  });

  it('a count column orders the divisions inside each direction too, not only the directions', () => {
    const overview = build({}, { key: 'EXAMEN_SM', direction: 'desc' });
    expect(overview.groups.map(g => g.id)).toEqual(['dir-daf', 'dir-dcp']);
    expect(overview.groups[0].divisions.map(d => d.id)).toEqual(['div-dbm', 'div-drh', 'div-dsi']);
  });

  it('the name columns sort A to Z and back', () => {
    expect(build({}, { key: 'division', direction: 'asc' }).groups[0].divisions.map(d => d.abbreviation)).toEqual([
      'DBM',
      'DRH',
      'DSI',
    ]);
    expect(build({}, { key: 'direction', direction: 'desc' }).groups.map(g => g.abbreviation)).toEqual(['DCP', 'DAF']);
  });

  it('withoutEmptyDivisions drops the divisions without dossier and the directions left empty', () => {
    const groups = withoutEmptyDivisions(build({ launchYear: '2027' }).groups);
    expect(groups.map(g => g.id)).toEqual(['dir-daf']);
    expect(groups[0].divisions.map(d => d.id)).toEqual(['div-dbm']);
  });
});

describe('daosHref', () => {
  it('opens /daos with the same filters as the count', () => {
    const filters = { ...ALL, launchYear: '2027', projectMaster: 'pm-a' };
    expect(daosHref({ filters, directionId: 'dir-daf', divisionId: 'div-dbm', stage: 'EXAMEN_SM' })).toBe(
      '/daos?direction=dir-daf&division=div-dbm&etape=EXAMEN_SM&annee=2027&projet=pm-a'
    );
  });

  it('a total under a phase uses /daos’ phase filter, and is no link for a phase /daos cannot filter', () => {
    expect(daosHref({ filters: { ...ALL, phase: 'preparation' } })).toBe('/daos?etape=PHASE_PREPARATION');
    expect(daosHref({ filters: { ...ALL, phase: 'execution' } })).toBeNull();
    // a stage column always can
    expect(daosHref({ filters: { ...ALL, phase: 'execution' }, stage: 'EXECUTION' })).toBe('/daos?etape=EXECUTION');
  });
});
