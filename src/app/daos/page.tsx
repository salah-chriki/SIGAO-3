'use client';

import { Card, CardContent } from '@/components/ui/card';
import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { OrgUnit } from '@/components/shared/org-unit';
import { PageHeader } from '@/components/ui/page-header';
import { PAGE_STACK } from '@/lib/page-frames';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { RefreshCw, PlusCircle, Download, List, Columns3, SlidersHorizontal } from 'lucide-react';
import { TransitionLink } from '@/components/shared/transition-link';
import {
  ROW_CONTROL,
  ROW_LINK,
  ROW_LINK_TEXT,
  ROW_TARGET,
  RowChevron,
  RowChevronCell,
  RowChevronHead,
} from '@/components/shared/row-link';
import type { ProjectStage, UserRole } from '@/lib/types';
import { getRoleLabel } from '@/lib/role-labels';
import { workingDaysText } from '@/lib/follow-up';
import {
  ArrivalCell,
  HolderCell,
  LastActionCell,
  LaunchDate,
  LinkRow,
  Reference,
  WaitingCell,
  waitingOfSummary,
  type Waiting,
} from '@/components/shared/dao-table-cells';
import { LoadError } from '@/components/shared/load-error';
import type { ProjectSummary } from '@/models/project';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterOptions } from '@/stores/project-master-store';
import { Suspense, memo, useCallback, useMemo, useState, useEffect, useRef, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { PHASES as LIFECYCLE_PHASES } from '@/lib/lifecycle-phases';
import { StageBadge } from '@/components/ui/status-badge';
import { useDirectionStore } from '@/stores/direction-store';
import { withAuth } from '@/hooks/withAuth';
import { useToast } from '@/hooks/use-toast';
import { useSearchParams } from 'next/navigation';
import { DashboardProjectsProvider } from '@/hooks/use-dashboard-projects';
import { StageBoard } from '@/components/shared/stage-board';
import { BOARD_ROLES } from '@/lib/alerts';
import { DaosPageSkeleton } from '@/components/ui/loading-skeletons';
import { exportToCSV, exportToExcel, formatProjectDataForExport } from '@/lib/export-utils';
import { BrandLogo } from '@/components/shared/brand-logo';
import { formatDateTime } from '@/lib/formatDateTime';
import { getProjectsSummaryPage, getProjectsSummaryFacets, type ProjectsSummaryFacets } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { Pagination } from '@/components/shared/pagination';
import { transformAndValidateProjectSummaryArray } from '@/models/project';
import { formatAmount } from '@/lib/format-amount';
import { useDivisionStore } from '@/stores/division-store';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { useUrlSort, sortParam } from '@/hooks/use-url-sort';
import { SortableHead } from '@/components/shared/sortable-head';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

/**
 * The "Projet" filter: up to thousands of options (2,658 for Admin on the perf data), so it can be searched. The
 * long list is mounted in batches while it opens (SearchableSelect), and the component is memoised so the page's
 * other re-renders (each keystroke in the search box) skip it.
 */
const ALL_PROJECTS = { value: 'all', label: 'Tous les projets' };
const ProjectFilter = memo(function ProjectFilter({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { id: string; title: string }[];
  onChange: (value: string) => void;
}) {
  const items = useMemo(() => options.map(pm => ({ value: pm.id, label: pm.title })), [options]);
  return (
    <SearchableSelect
      id="pm-filter"
      value={value}
      onChange={onChange}
      options={items}
      leading={ALL_PROJECTS}
      searchPlaceholder="Rechercher un projet…"
    />
  );
});

// One table row, memoized: typing in the search box re-renders the page, and without this every row
// re-rendered on each keystroke (search INP ~1.9 s at 500 rows; perf/FIXES.md, L4)
const DaoRow = memo(function DaoRow({ p, waiting, role }: { p: ProjectSummary; waiting: Waiting; role?: string }) {
  // The whole row opens the dossier with the mouse; the title stays the link for the keyboard and screen readers
  return (
    <LinkRow href={`/dao/${p.id}`}>
      <TableCell className="min-w-28 max-w-44 text-muted-foreground">
        <Reference value={p.dao.reference} />
      </TableCell>
      {/* Long titles and project names are cut after two lines (full text on hover): one row used to take up to
          seven lines, so a laptop screen showed two dossiers. The title is the row's main text: it carries the
          weight, the reference beside it stays secondary. */}
      <TableCell className="min-w-48 max-w-md font-medium">
        <TransitionLink href={`/dao/${p.id}`} className="line-clamp-2 hover:underline" title={p.name}>
          {p.name}
        </TransitionLink>
        {/* the project under the title: its own column left room for the arrival and the last action */}
        {p.projectMaster && (
          <TransitionLink
            href={`/projects-cadres/${p.projectMaster.id}`}
            className="mt-1 line-clamp-1 text-xs font-normal text-muted-foreground hover:underline"
            title={p.projectMaster.title}
          >
            {p.projectMaster.title}
          </TransitionLink>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <OrgUnit direction={p.directionAbbreviation} division={p.divisionAbbreviation} />
      </TableCell>
      <TableCell>
        <StageBadge stage={p.stage} contracted={!!p.followUp?.contracted} />
      </TableCell>
      <TableCell className="min-w-28">
        {p.followUp ? <HolderCell followUp={p.followUp} role={role} /> : <WaitingCell waiting={waiting} />}
      </TableCell>
      <TableCell className="hidden whitespace-nowrap xl:table-cell">
        <ArrivalCell followUp={p.followUp} />
      </TableCell>
      <TableCell className="hidden min-w-40 max-w-56 xl:table-cell">
        <LastActionCell action={p.lastAction} />
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <LaunchDate stage={p.stage} date={p.dao.expectedLaunchDate} />
      </TableCell>
      <TableCell numeric className="font-semibold">
        {formatAmount(p.dao.estimatedBudget)}
      </TableCell>
      {/* time since creation, the creation date under it: on very wide screens only (2xl had no room left) */}
      <TableCell className="hidden whitespace-nowrap text-muted-foreground 3xl:table-cell">
        {p.followUp?.totalWorkingDays != null && !p.followUp.finished
          ? workingDaysText(p.followUp.totalWorkingDays)
          : EMPTY_CELL}
        {p.createdAt && <span className="block text-xs">créé le {formatDateTime(p.createdAt, 'dd/MM/yyyy')}</span>}
      </TableCell>
      <RowChevronCell />
    </LinkRow>
  );
});

/**
 * The same dossier as a card, for phones: a 12-column table there showed two columns inside a small scrolling box.
 * The title is the link; the stage, who it waits on and the budget are what people scan the list for.
 */
const DaoCard = memo(function DaoCard({ p, waiting, role }: { p: ProjectSummary; waiting: Waiting; role?: string }) {
  return (
    <li className={cn(ROW_TARGET, 'space-y-2 rounded-md border p-4 text-sm')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        {p.dao.reference && <Reference value={p.dao.reference} className="text-muted-foreground" />}
        <span className="flex items-center gap-2">
          <StageBadge stage={p.stage} contracted={!!p.followUp?.contracted} />
          <RowChevron />
        </span>
      </div>
      <TransitionLink href={`/dao/${p.id}`} className={ROW_LINK}>
        <span className={ROW_LINK_TEXT}>{p.name}</span>
      </TransitionLink>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <div>
          <dt className="text-xs text-muted-foreground">Chez</dt>
          <dd>{p.followUp ? <HolderCell followUp={p.followUp} role={role} /> : <WaitingCell waiting={waiting} />}</dd>
        </div>
        {p.followUp?.stageEnteredAt && !p.followUp.finished && (
          <div>
            <dt className="text-xs text-muted-foreground">Arrivé à l’étape</dt>
            <dd>
              <ArrivalCell followUp={p.followUp} />
            </dd>
          </div>
        )}
      </dl>
      <details className={cn(ROW_CONTROL, 'cursor-auto border-t pt-2')}>
        <summary className="cursor-pointer font-medium text-primary-text">Détails du dossier</summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
          {p.lastAction && (
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Dernière action</dt>
              <dd>
                <LastActionCell action={p.lastAction} />
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">Budget (MAD)</dt>
            <dd className="font-semibold tabular-nums">{formatAmount(p.dao.estimatedBudget)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Direction / Division</dt>
            <dd>
              <OrgUnit direction={p.directionAbbreviation} division={p.divisionAbbreviation} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Lancement prévu</dt>
            <dd>
              <LaunchDate stage={p.stage} date={p.dao.expectedLaunchDate} />
            </dd>
          </div>
        </dl>
        {/* The project, like the table's « Projet » column (the initiator was dropped from the list) */}
        {p.projectMaster && (
          <p className="line-clamp-2 text-xs text-muted-foreground" title={p.projectMaster.title}>
            Projet : {p.projectMaster.title}
          </p>
        )}
      </details>
    </li>
  );
});

/** Each filter's URL parameter (French, like ?vue=etapes) */
const DAO_FILTER_PARAMS = {
  search: 'q',
  directionId: 'direction',
  divisionId: 'division',
  stage: 'etape',
  projectMaster: 'projet',
  waitingFor: 'attente',
  situation: 'situation',
  launchYear: 'annee',
  nature: 'nature',
  passationMode: 'mode',
  priority: 'priorite',
  // who holds the dossier now and for how long (SIGAO-API DossierHold): the bottleneck report links here with them
  holder: 'chez',
  wait: 'delai',
  minDays: 'jours',
  arrivedFrom: 'arrive_du',
  arrivedTo: 'arrive_au',
} as const;
const DAO_TEXT_FILTERS = ['search', 'arrivedFrom', 'arrivedTo'] as const;

/**
 * The sortable columns (SIGAO-API Utilities/SummarySort keys), with what each direction means. « En attente de »
 * ascending puts the dossiers whose last activity is oldest first: those waiting the longest.
 */
const DAO_SORTS = {
  reference: {
    asc: 'par référence croissante',
    desc: 'par référence décroissante',
    menu: ['Référence croissante', 'Référence décroissante'],
  },
  titre: { asc: 'par titre, de A à Z', desc: 'par titre, de Z à A', menu: ['Titre, de A à Z', 'Titre, de Z à A'] },
  etape: {
    asc: 'par étape, des moins avancés aux plus avancés',
    desc: 'par étape, des plus avancés aux moins avancés',
    menu: ['Étape, les moins avancés d’abord', 'Étape, les plus avancés d’abord'],
  },
  attente: {
    asc: 'par attente, les plus longues d’abord',
    desc: 'par attente, les plus courtes d’abord',
    menu: ['Attente, les plus longues d’abord', 'Attente, les plus courtes d’abord'],
  },
  arrivee: {
    asc: 'par arrivée à l’étape, la plus ancienne d’abord',
    desc: 'par arrivée à l’étape, la plus récente d’abord',
    menu: ['Arrivée à l’étape, la plus ancienne d’abord', 'Arrivée à l’étape, la plus récente d’abord'],
  },
  age: {
    asc: 'par durée du traitement, les plus longs d’abord',
    desc: 'par durée du traitement, les plus courts d’abord',
    menu: ['Traitement, les plus longs d’abord', 'Traitement, les plus courts d’abord'],
  },
  lancement: {
    asc: 'par date de lancement, la plus proche d’abord',
    desc: 'par date de lancement, la plus lointaine d’abord',
    menu: ['Lancement prévu, le plus tôt d’abord', 'Lancement prévu, le plus tard d’abord'],
  },
  budget: {
    asc: 'par budget croissant',
    desc: 'par budget décroissant',
    menu: ['Budget croissant', 'Budget décroissant'],
  },
  creation: {
    asc: 'du plus ancien au plus récent',
    desc: 'du plus récent au plus ancien',
    menu: ['Les plus anciens d’abord', 'Les plus récents d’abord'],
  },
} as const;
const DAO_SORT_KEYS = Object.keys(DAO_SORTS) as (keyof typeof DAO_SORTS)[];
/** The phone view's sort menu: "none" is the default order */
const NO_SORT = 'defaut';
/** The filters behind « Plus de filtres » */
// « Chez » and « Délai de traitement » are on the main row: the questions every role asks of the list
const DAO_MORE_FILTERS = [
  'situation',
  'minDays',
  'arrivedFrom',
  'arrivedTo',
  'launchYear',
  'nature',
  'passationMode',
  'priority',
] as const;

/** « Chez »: who holds the dossier now, ONSSA services and outside parties (lib/follow-up) */
const HOLDERS = [
  { value: 'ST', label: 'Service technique (ST)' },
  { value: 'SM', label: 'Service des marchés (SM)' },
  { value: 'SB', label: 'Service budget (SB)' },
  { value: 'CE', label: 'Contrôleur d’État (CE)' },
  { value: 'COMMISSION', label: 'Commission d’appel d’offres' },
  { value: 'TITULAIRE', label: 'Titulaire du marché' },
  { value: 'CONTROLE', label: 'Organe de contrôle (visa)' },
  { value: 'DELAI_LEGAL', label: 'Délai légal de remise des offres' },
];
/** The wait against the stage's thresholds (Calendrier et seuils) */
const WAITS = [
  { value: 'warning', label: 'Attente longue ou bloqué' },
  { value: 'critical', label: 'Bloqué' },
];

/**
 * One « Chez » select for two URL parameters: « Vous (à traiter) » is the inbox rule (?attente=: what the user's role
 * must act on, steps it records for an outside party included), every other option the holder (?chez=, the bottleneck
 * report links here with it). Choosing one clears the other.
 */
const MINE_PREFIX = 'attente:';
const MIN_DAYS = [5, 10, 20, 40].map(n => ({ value: String(n), label: `${n} j. ouvrés ou plus` }));

/**
 * Phases offered in the stage filter, besides each stage: the stage tracker's phases (lib/lifecycle-phases, the same
 * stages as SIGAO-API DaoFollowUp.PhaseStages), with their first and last stage as the hint.
 */
const PHASES = LIFECYCLE_PHASES.flatMap(phase =>
  phase.filter
    ? [
        {
          value: phase.filter.value,
          label: phase.filter.label,
          hint: `${STAGE_DISPLAY_NAMES[phase.stages[0]]} → ${STAGE_DISPLAY_NAMES[phase.stages[phase.stages.length - 1]]}`,
        },
      ]
    : []
);

/** The roles a dossier can wait on, in workflow order (lib/task-inbox, up to contractualisation) */
const WAITING_ROLES: UserRole[] = ['ST', 'SM', 'CE', 'SB'];

const SITUATIONS = [
  { value: 'late', label: 'Lancement en retard' },
  { value: 'correction', label: 'Retourné pour correction' },
  { value: 'rework', label: 'Retourné au moins deux fois' },
] as const;

/** One « all or a value » select of the follow-up filters */
function OptionFilter({
  id,
  label,
  value,
  allLabel,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{allLabel}</SelectItem>
          {options.map(o => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// The API sends projectMasterId: null for a project without a master, which isProjectSummary rejects; such
// projects show like any other.
function toProjectSummaries(items: unknown[]): ProjectSummary[] {
  return transformAndValidateProjectSummaryArray(
    items.map(item => {
      const row = item as { projectMasterId?: string | null };
      return row.projectMasterId === null ? { ...row, projectMasterId: undefined } : row;
    })
  );
}

// perf/adr/0002 step 1: the list is filtered, sorted and paged on the server (rules in perf/contract/README.md),
// so only one page of rows is loaded and rendered.
function ServerPagedDaosPage({ viewSwitch }: { viewSwitch?: ReactNode }) {
  const { user } = useAuthStore();
  const { projectMasters } = useProjectMasterOptions();
  const { directions } = useDirectionStore();
  const { toast } = useToast();

  // The filters live in the URL (?q=&direction=&division=&etape=&projet=), like the page number: coming back from a
  // dossier, a refresh or a shared link shows the same filtered list (useUrlFilters).
  const {
    values: filters,
    applied: query,
    appliedKey,
    setFilter,
    setFilters,
    reset: resetFilters,
    activeCount,
    isFiltered,
  } = useUrlFilters({ params: DAO_FILTER_PARAMS, text: DAO_TEXT_FILTERS });
  const { divisions } = useDivisionStore();

  const [result, setResult] = useState<{ items: ProjectSummary[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [facets, setFacets] = useState<ProjectsSummaryFacets | null>(null);
  const [reload, setReload] = useState(0);
  const requestId = useRef(0);

  // « Chez »: each row carries the API's follow-up (HolderCell). A row without one (no DAO stage yet) falls back to
  // the roles the API says it waits on. The page used to load the whole dashboard list (every dossier of the scope,
  // 160 KB to MBs) only for that fallback, and its rows showed "…" until it arrived.
  const waitingFor = (p: ProjectSummary): Waiting => waitingOfSummary(p, user?.role);

  // The column sort (?tri=): not a filter, but a new order starts again at page 1
  const { sort, setSort, toggle: toggleSort } = useUrlSort(DAO_SORT_KEYS);
  const sortValue = sortParam(sort);
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(
    `${appliedKey}|${sortValue}`,
    result?.total ?? null
  );

  // Loading while the last request asked for has not answered (a new one is asked once the URL has settled)
  const requestKey = `${appliedKey}
${sortValue}
${page}
${pageSize}
${reload}`;
  const [startedKey, setStartedKey] = useState<string | null>(null);
  if (settled && startedKey !== requestKey) setStartedKey(requestKey);
  const [doneKey, setDoneKey] = useState<string | null>();
  const loading = doneKey !== startedKey;

  useEffect(() => {
    if (!settled) return; // the URL is still catching up with the page (a fetch during a navigation can hang)
    const id = ++requestId.current;
    getProjectsSummaryPage({ ...query, sort: sortValue || undefined, page, pageSize })
      .then(r => {
        if (id !== requestId.current) return; // a newer request superseded this one
        setResult({ items: toProjectSummaries(r.items), total: r.total });
        setError(null);
      })
      .catch(() => {
        if (id === requestId.current) setError('Une erreur inattendue est survenue');
      })
      .finally(() => {
        if (id === requestId.current) setDoneKey(requestKey);
      });
  }, [query, sortValue, page, pageSize, settled, reload, requestKey]);

  useEffect(() => {
    getProjectsSummaryFacets()
      .then(setFacets)
      .catch(() => setFacets({ directionIds: [], divisionIds: [], stages: [], projectMasterIds: [] }));
  }, []);

  // The dropdowns offer the values present in the user's whole scope. A value the URL asks for stays offered even
  // when it isn't (a link from another user), so the control shows what the list is filtered by.
  const availableDirections = useMemo(() => {
    const used = new Set(facets?.directionIds ?? []);
    return directions.filter(d => d.id !== 'dir-admin' && (used.has(d.id) || d.id === filters.directionId));
  }, [facets, directions, filters.directionId]);
  // Divisions of the chosen direction only, so no combination leads to an empty list by construction
  const availableDivisions = useMemo(() => {
    const used = facets?.divisionIds ? new Set(facets.divisionIds) : null;
    return divisions.filter(
      d =>
        d.id === filters.divisionId ||
        ((!used || used.has(d.id)) && (filters.directionId === ANY || d.directionId === filters.directionId))
    );
  }, [facets, divisions, filters.directionId, filters.divisionId]);
  const availableStages = useMemo(() => {
    const used = new Set(facets?.stages ?? []);
    return STAGES.filter(stage => used.has(stage) || stage === filters.stage);
  }, [facets, filters.stage]);
  const availableProjectMasters = useMemo(() => {
    const used = new Set(facets?.projectMasterIds ?? []);
    return projectMasters.filter(pm => used.has(pm.id) || pm.id === filters.projectMaster);
  }, [facets, projectMasters, filters.projectMaster]);
  const setProjectMaster = useCallback((value: string) => setFilter('projectMaster', value), [setFilter]);

  // The follow-up filters' options: the values present in the user's scope, plus the one the URL asks for
  const withCurrent = (values: string[] | undefined, current: string) =>
    [...new Set([...(values ?? []), ...(current !== ANY ? [current] : [])])].map(v => ({ value: v, label: v }));
  const natureOptions = withCurrent(facets?.natures, filters.nature);
  const modeOptions = withCurrent(facets?.passationModes, filters.passationMode).map(o => ({
    ...o,
    label: o.value === 'AO' ? 'Appel d’offres (AO)' : o.value === 'BC' ? 'Bon de commande (BC)' : o.value,
  }));
  const priorityOptions = withCurrent(facets?.priorities, filters.priority);
  const yearOptions = withCurrent(facets?.launchYears?.map(String), filters.launchYear);
  // the user's own turn first, then every holder; a link with another role's ?attente= keeps its option
  const ownTurn = WAITING_ROLES.includes(user?.role as UserRole) ? (user?.role as UserRole) : null;
  const turnRoles = [ownTurn, filters.waitingFor !== ANY ? (filters.waitingFor as UserRole) : null].filter(
    (role, i, all): role is UserRole => !!role && all.indexOf(role) === i
  );
  const holderOptions = [
    ...turnRoles.map(role => ({
      value: `${MINE_PREFIX}${role}`,
      label: role === ownTurn ? 'Vous (à traiter)' : `À traiter par le ${getRoleLabel(role)}`,
    })),
    ...HOLDERS,
  ];
  const holderValue = filters.waitingFor !== ANY ? `${MINE_PREFIX}${filters.waitingFor}` : filters.holder;
  const setHolder = (value: string) =>
    value.startsWith(MINE_PREFIX)
      ? setFilters({ waitingFor: value.slice(MINE_PREFIX.length), holder: ANY })
      : setFilters({ holder: value, waitingFor: ANY });
  // « Plus de filtres » stays open while one of its filters is on (a link, back from a dossier)
  // a select is off at ANY, a date field when empty
  const moreActive = DAO_MORE_FILTERS.filter(k => query[k] !== ANY && query[k] !== '').length;
  const [moreOpen, setMoreOpen] = useState(false);
  const showMore = moreOpen || moreActive > 0;
  // A new direction clears a division that belongs to another one, in the same navigation
  const setDirection = (value: string) => {
    const division = divisions.find(d => d.id === filters.divisionId);
    const keepDivision = value === ANY || !division || division.directionId === value;
    setFilters(keepDivision ? { directionId: value } : { directionId: value, divisionId: ANY });
  };

  // The export fetches every matching row, which takes a moment on a long list: the button shows it is working
  // and can't be clicked twice
  const [exporting, setExporting] = useState(false);
  const exportRows = async (format: 'csv' | 'excel') => {
    if (exporting) return;
    setExporting(true);
    try {
      // in the order on screen
      const all = await getProjectsSummaryPage({ ...query, sort: sortValue || undefined, pageSize: 0 });
      const rows = toProjectSummaries(all.items);
      const data = formatProjectDataForExport(rows);
      if (format === 'csv') await exportToCSV(data, 'appels-offres');
      else await exportToExcel(data, 'appels-offres');
      toast({
        title: 'Export réussi',
        description: `${rows.length} appel${rows.length > 1 ? 's' : ''} d’offres exporté${rows.length > 1 ? 's' : ''} au format ${
          format === 'csv' ? 'CSV' : 'Excel'
        }${isFiltered ? ', selon les filtres en cours' : ''}.`,
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Erreur d’export',
        description:
          format === 'csv'
            ? 'Impossible d’exporter les données au format CSV.'
            : 'Impossible d’exporter les données au format Excel.',
      });
    } finally {
      setExporting(false);
    }
  };

  const isSt = user?.role === 'ST';

  // The same name as the menu entry for every role, so the page is where the menu said it would be
  const pageTitle = 'Appels d’offres';
  const pageDescription = isSt ? 'Dossiers de vos directions et divisions.' : undefined;

  if (!result && loading) {
    // With the "Liste" / "Par étape" switch, the real header stays on screen while the list loads, so moving between
    // the two views never hides the switch behind a skeleton.
    return (
      <DaosPageSkeleton
        st={isSt}
        canCreate={isSt && !!user?.projectAccesses?.length}
        header={
          viewSwitch && !isSt ? (
            <PageHeader title={pageTitle} description={pageDescription} actions={viewSwitch} />
          ) : undefined
        }
      />
    );
  }

  if (error && !result) {
    return (
      <div className={PAGE_STACK}>
        <PageHeader title={pageTitle} />
        <LoadError title="La liste des appels d’offres n’a pas pu être chargée" onRetry={() => setReload(n => n + 1)} />
      </div>
    );
  }

  const total = result?.total ?? 0;

  return (
    <div className={PAGE_STACK}>
      {/* One page title for every role; ST users with project access also get the back button and "Nouveau DAO" */}
      <PageHeader
        title={pageTitle}
        titleAddon={
          <>
            <span className="text-2xl font-normal text-muted-foreground md:text-3xl">{total}</span>
            {loading && <RefreshCw className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />}
          </>
        }
        description={pageDescription}
        actions={
          <>
            {viewSwitch}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" loading={exporting} disabled={total === 0}>
                  <Download aria-hidden="true" />
                  Exporter
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="font-normal text-muted-foreground">
                  {isFiltered ? `Les ${total} résultats filtrés` : `Les ${total} appels d’offres`}
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => void exportRows('excel')}>
                  <BrandLogo brand="excel" />
                  .xlsx
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exportRows('csv')}>CSV (.csv)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {isSt && user?.projectAccesses && user.projectAccesses.length > 0 && (
              <Button asChild>
                <TransitionLink href="/dao/new">
                  <PlusCircle aria-hidden="true" />
                  Nouveau DAO
                </TransitionLink>
              </Button>
            )}
          </>
        }
      />
      <Card>
        <CardContent>
          <FilterBar
            label="Filtrer les appels d’offres"
            activeCount={activeCount}
            onReset={resetFilters}
            collapseOnPhone
            count={isFiltered && <ResultCount total={result?.total ?? null} loading={loading} />}
            className="lg:grid-cols-4 xl:grid-cols-4"
          >
            <div className="grid gap-2">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                type="search"
                placeholder="Titre, référence…"
                aria-description="Recherche par titre, référence, initiateur ou projet."
                value={filters.search}
                onChange={e => setFilter('search', e.target.value)}
              />
            </div>
            {user?.role !== 'ST' && (
              <div className="grid gap-2">
                <Label htmlFor="direction-filter">Direction</Label>
                <Select value={filters.directionId} onValueChange={setDirection}>
                  <SelectTrigger id="direction-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les directions</SelectItem>
                    {availableDirections.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {(availableDivisions.length > 1 || filters.divisionId !== ANY) && (
              <div className="grid gap-2">
                <Label htmlFor="division-filter">Division</Label>
                <Select value={filters.divisionId} onValueChange={value => setFilter('divisionId', value)}>
                  <SelectTrigger id="division-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Toutes les divisions</SelectItem>
                    {availableDivisions.map(d => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.abbreviation || d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="stage-filter">Étape</Label>
              <Select value={filters.stage} onValueChange={value => setFilter('stage', value)}>
                <SelectTrigger id="stage-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les étapes</SelectItem>
                  <SelectGroup>
                    <SelectLabel>Phases</SelectLabel>
                    {PHASES.map(phase => (
                      <SelectItem key={phase.value} value={phase.value} textValue={phase.label}>
                        {phase.label} <span className="text-muted-foreground">({phase.hint})</span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Étapes</SelectLabel>
                    {availableStages.map(s => (
                      <SelectItem key={s} value={s}>
                        {STAGE_DISPLAY_NAMES[s as ProjectStage]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pm-filter">Projet</Label>
              <ProjectFilter
                value={filters.projectMaster}
                options={availableProjectMasters}
                onChange={setProjectMaster}
              />
            </div>
            <OptionFilter
              id="holder-filter"
              label="Chez"
              value={holderValue}
              allLabel="Tout le monde"
              options={holderOptions}
              onChange={setHolder}
            />
            <OptionFilter
              id="wait-filter"
              label="Délai de traitement"
              value={filters.wait}
              allLabel="Tous les délais"
              options={WAITS}
              onChange={value => setFilter('wait', value)}
            />
            {showMore && (
              <>
                <OptionFilter
                  id="situation-filter"
                  label="Situation"
                  value={filters.situation}
                  allLabel="Toutes les situations"
                  options={SITUATIONS}
                  onChange={value => setFilter('situation', value)}
                />
                <OptionFilter
                  id="days-filter"
                  label="Attente chez le détenteur"
                  value={filters.minDays}
                  allLabel="Toutes les durées"
                  options={MIN_DAYS}
                  onChange={value => setFilter('minDays', value)}
                />
                <div className="grid gap-2">
                  <Label htmlFor="arrived-from">Arrivé à l’étape du</Label>
                  <Input
                    id="arrived-from"
                    type="date"
                    value={filters.arrivedFrom}
                    onChange={e => setFilter('arrivedFrom', e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="arrived-to">au</Label>
                  <Input
                    id="arrived-to"
                    type="date"
                    value={filters.arrivedTo}
                    onChange={e => setFilter('arrivedTo', e.target.value)}
                  />
                </div>
                <OptionFilter
                  id="year-filter"
                  label="Année de lancement"
                  value={filters.launchYear}
                  allLabel="Toutes les années"
                  options={yearOptions}
                  onChange={value => setFilter('launchYear', value)}
                />
                <OptionFilter
                  id="nature-filter"
                  label="Nature"
                  value={filters.nature}
                  allLabel="Toutes les natures"
                  options={natureOptions}
                  onChange={value => setFilter('nature', value)}
                />
                <OptionFilter
                  id="mode-filter"
                  label="Mode de passation"
                  value={filters.passationMode}
                  allLabel="Tous les modes"
                  options={modeOptions}
                  onChange={value => setFilter('passationMode', value)}
                />
                <OptionFilter
                  id="priority-filter"
                  label="Priorité"
                  value={filters.priority}
                  allLabel="Toutes les priorités"
                  options={priorityOptions}
                  onChange={value => setFilter('priority', value)}
                />
              </>
            )}
            {moreActive === 0 && (
              // The grid's last cell, on the line of the fields' boxes
              <Button
                type="button"
                variant="ghost"
                className="justify-self-start md:self-end"
                aria-expanded={showMore}
                onClick={() => setMoreOpen(open => !open)}
              >
                <SlidersHorizontal aria-hidden="true" />
                {showMore ? 'Moins de filtres' : 'Plus de filtres'}
              </Button>
            )}
          </FilterBar>
          {error && result && (
            <div className="mb-4">
              <LoadError
                title="La liste n’a pas pu être mise à jour"
                description="Les lignes affichées correspondent aux filtres, au tri ou à la page précédents. Réessayez."
                onRetry={() => setReload(n => n + 1)}
              />
            </div>
          )}
          {result && result.items.length > 0 ? (
            <>
              {/* On a phone there are no column headers: the same sorts from a menu */}
              <div className="mb-3 flex items-center gap-2 md:hidden">
                <Label htmlFor="daos-sort-phone" className="shrink-0 text-sm">
                  Trier
                </Label>
                <Select
                  // newest first is the default order, whichever way it was chosen
                  value={!sortValue || sortValue === '-creation' ? NO_SORT : sortValue}
                  onValueChange={value =>
                    setSort(
                      value === NO_SORT
                        ? null
                        : { key: value.replace(/^-/, ''), direction: value.startsWith('-') ? 'desc' : 'asc' }
                    )
                  }
                >
                  <SelectTrigger id="daos-sort-phone" className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SORT}>Plus récents d’abord</SelectItem>
                    <SelectItem value="creation">{DAO_SORTS.creation.menu[0]}</SelectItem>
                    {DAO_SORT_KEYS.filter(key => key !== 'creation').flatMap(key => [
                      <SelectItem key={key} value={key}>
                        {DAO_SORTS[key].menu[0]}
                      </SelectItem>,
                      <SelectItem key={`-${key}`} value={`-${key}`}>
                        {DAO_SORTS[key].menu[1]}
                      </SelectItem>,
                    ])}
                  </SelectContent>
                </Select>
              </div>
              <ul aria-label="Liste des appels d’offres" className="space-y-3 md:hidden" aria-busy={loading}>
                {result.items.map((p: ProjectSummary) => (
                  <DaoCard key={p.id} p={p} waiting={waitingFor(p)} role={user?.role} />
                ))}
              </ul>
              <Table
                fitScreen
                busy={loading}
                containerClassName="table-fit-screen hidden rounded-md border md:block"
                scrollLabel="Liste des appels d’offres"
              >
                <TableHeader className="sticky top-0 z-20 bg-card border-b">
                  <TableRow>
                    <SortableHead
                      sortKey="reference"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.reference.asc}
                      descending={DAO_SORTS.reference.desc}
                    >
                      Référence
                    </SortableHead>
                    <SortableHead
                      sortKey="titre"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.titre.asc}
                      descending={DAO_SORTS.titre.desc}
                    >
                      Titre
                    </SortableHead>
                    {/* from 2xl: on a laptop it pushed the budget out of view (the project is a filter above) */}
                    <TableHead className="whitespace-nowrap">Direction / Division</TableHead>
                    <SortableHead
                      sortKey="etape"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.etape.asc}
                      descending={DAO_SORTS.etape.desc}
                    >
                      Étape
                    </SortableHead>
                    <SortableHead
                      sortKey="attente"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.attente.asc}
                      descending={DAO_SORTS.attente.desc}
                    >
                      Chez
                    </SortableHead>
                    <SortableHead
                      sortKey="arrivee"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.arrivee.asc}
                      descending={DAO_SORTS.arrivee.desc}
                      className="hidden whitespace-nowrap xl:table-cell"
                    >
                      Arrivé à l’étape
                    </SortableHead>
                    <TableHead className="hidden xl:table-cell">Dernière action</TableHead>
                    <SortableHead
                      sortKey="lancement"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.lancement.asc}
                      descending={DAO_SORTS.lancement.desc}
                      className="hidden whitespace-nowrap lg:table-cell"
                    >
                      Lancement prévu
                    </SortableHead>
                    {/* Lots and documents left the table for the arrival and the last action (on the dossier page and
                        in the export) */}
                    <SortableHead
                      sortKey="budget"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.budget.asc}
                      descending={DAO_SORTS.budget.desc}
                      className="text-right"
                      align="right"
                    >
                      Budget (MAD)
                    </SortableHead>
                    <SortableHead
                      sortKey="age"
                      sort={sort}
                      onSort={toggleSort}
                      ascending={DAO_SORTS.age.asc}
                      descending={DAO_SORTS.age.desc}
                      className="hidden whitespace-nowrap 3xl:table-cell"
                    >
                      Traitement
                    </SortableHead>
                    <RowChevronHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((p: ProjectSummary) => (
                    <DaoRow key={p.id} p={p} waiting={waitingFor(p)} role={user?.role} />
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                loading={loading}
              />
            </>
          ) : (
            <NoResults
              filtered={isFiltered}
              onReset={resetFilters}
              emptyTitle="Aucun appel d’offres"
              emptyDescription="Les appels d’offres apparaîtront ici une fois créés."
              noMatchDescription="Aucun appel d’offres ne correspond à ces filtres. Modifiez-les ou réinitialisez-les."
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** The filters both views have: switching view keeps them */
const SHARED_FILTERS = ['q', 'direction', 'attente'] as const;

/** "Liste" / "Par étape", kept in ?vue= so a link or a refresh opens the same view. */
function DaosViewSwitch({ view }: { view: 'liste' | 'etapes' }) {
  const params = useSearchParams();
  const hrefOf = (id: 'liste' | 'etapes') => {
    if (id === view) return `/daos${params?.size ? `?${params}` : ''}`;
    const next = new URLSearchParams();
    if (id === 'etapes') next.set('vue', 'etapes');
    for (const name of SHARED_FILTERS) {
      const value = params?.get(name);
      if (value) next.set(name, value);
    }
    return `/daos${next.size ? `?${next}` : ''}`;
  };
  const options = [
    { id: 'liste', label: 'Liste', href: hrefOf('liste'), icon: List },
    { id: 'etapes', label: 'Par étape', href: hrefOf('etapes'), icon: Columns3 },
  ] as const;
  return (
    // A segmented control, not two buttons: one bordered 40 px box (the height of "Exporter" beside it), the current
    // view raised on a card surface. A filled primary segment read as a call to action and outweighed the page's
    // real actions; two 32 px buttons next to a 40 px one sat out of line.
    <nav
      aria-label="Affichage des appels d’offres"
      className="flex h-10 w-full items-center gap-1 rounded-md border border-input bg-muted p-1 sm:w-auto"
    >
      {options.map(o => {
        const current = view === o.id;
        return (
          <TransitionLink
            key={o.id}
            href={o.href}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'inline-flex h-full flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-sm px-3 text-sm font-medium transition-colors sm:flex-none',
              'ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              '[&>svg]:size-4 [&>svg]:shrink-0',
              current
                ? 'bg-card text-primary-text ring-1 ring-border'
                : 'text-muted-foreground hover:bg-card hover:text-foreground'
            )}
          >
            <o.icon aria-hidden="true" />
            {o.label}
          </TransitionLink>
        );
      })}
    </nav>
  );
}

/** The SM's board: every dossier by stage, from the slim dashboard list (not the paged summary). */
function StageBoardView({ viewSwitch }: { viewSwitch: ReactNode }) {
  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Supervision des appels d’offres"
        description="Tous les appels d’offres par étape, de l’élaboration à la contractualisation."
        actions={viewSwitch}
      />
      <DashboardProjectsProvider enabled>
        <StageBoard />
      </DashboardProjectsProvider>
    </div>
  );
}

function DaosViews() {
  const { user } = useAuthStore();
  const params = useSearchParams();
  const hasBoard = !!user && BOARD_ROLES.includes(user.role);
  const view = hasBoard && params?.get('vue') === 'etapes' ? 'etapes' : 'liste';
  const viewSwitch = hasBoard ? <DaosViewSwitch view={view} /> : undefined;
  return view === 'etapes' ? (
    <StageBoardView viewSwitch={viewSwitch} />
  ) : (
    <ServerPagedDaosPage viewSwitch={viewSwitch} />
  );
}

const AuthedDaosPage = withAuth(DaosViews, ['Admin', 'ST', 'SM', 'Consultant']);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function DaosRoute() {
  return (
    <Suspense fallback={<DaosPageSkeleton />}>
      <AuthedDaosPage />
    </Suspense>
  );
}
