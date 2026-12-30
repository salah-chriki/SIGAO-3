import { Loader2, type LucideIcon } from 'lucide-react';
import { AuthBrand, AuthCard, AuthShell } from '@/components/auth/auth-shell';
import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { STAGES } from '@/lib/organization';
import { hasAlertCentre, SUPERVISION_ROLES } from '@/lib/alerts';
import type { UserRole } from '@/lib/types';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from './loading-region';
import { ALERT_STRIP, ALERT_STRIP_ITEM, ALERT_TILE, ALERT_TILES, DAO_TAB_COLUMNS, PAGE_STACK } from '@/lib/page-frames';
import {
  CardTitleSkeleton,
  ChartCardSkeleton,
  FilterSkeleton,
  FormSkeleton,
  KpiGridSkeleton,
  LabelSkeleton,
  PageHeaderSkeleton,
  SectionHeaderSkeleton,
  StatusStripBodySkeleton,
  TableSkeleton,
  type SkeletonColumn,
} from './building-blocks';

// One skeleton per page, shaped like that page. Pages inside an app layout (header + padded <main>) render only
// their content here; the full-screen pages (sign-in, password) bring their own centred frame.

// ---------------------------------------------------------------------------------------------------------------
// Full-screen pages
// ---------------------------------------------------------------------------------------------------------------

interface AuthCardSkeletonProps {
  label: string;
  /** The page's h1, drawn for real: it never changes, so the page swaps in without moving */
  title: string;
  /** Its description, drawn for real too */
  description?: string;
  /** The page's icon, shown for real since it never changes; none on the sign-in card */
  icon?: LucideIcon;
  /** Input fields in the form */
  fields: number;
  /** The password rules box under the new-password field */
  rules?: boolean;
  /** Lines in the card's footer (sign-in: the link and the help line; password pages: the way back) */
  footer?: number;
}

/** The sign-in and password pages while their code loads: the same AuthShell and card header as the real page */
export function AuthCardSkeleton({
  label,
  title,
  description,
  icon,
  fields,
  rules = false,
  footer = 0,
}: AuthCardSkeletonProps) {
  return (
    <LoadingRegion label={label}>
      <AuthShell landmark={false}>
        <AuthCard
          icon={icon}
          title={title}
          description={description}
          footer={
            footer > 0 ? (
              <div className="space-y-2">
                {Array.from({ length: footer }).map((_, i) => (
                  <Skeleton key={i} className={cn('mx-auto h-4', i === 0 ? 'w-40' : 'w-64 max-w-full')} />
                ))}
              </div>
            ) : undefined
          }
        >
          <div className="space-y-4">
            {Array.from({ length: fields }).map((_, i) => (
              <Fragment key={i}>
                <div className="space-y-2">
                  <LabelSkeleton />
                  <Skeleton className="h-10 w-full" />
                </div>
                {rules && i === fields - 2 && <Skeleton className="h-40 w-full" />}
              </Fragment>
            ))}
            <Skeleton className="h-10 w-full" />
          </div>
        </AuthCard>
      </AuthShell>
    </LoadingRegion>
  );
}

/**
 * The ONSSA splash shown while the app decides where to send the user (home redirect, right after sign-in, sign-out,
 * session restore on a sign-in page). It says in words what is happening, next to a spinner: the former card of
 * grey text lines looked like content that never arrived.
 */
export function SplashSkeleton({ label = 'Chargement de SIGAO' }: { label?: string }) {
  return (
    <LoadingRegion
      label={label}
      className="flex min-h-dvh w-full flex-col items-center justify-center bg-muted-subtle p-4"
    >
      <div className="flex flex-col items-center gap-6" aria-hidden="true">
        <AuthBrand />
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          {label}…
        </p>
      </div>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Role home (/dashboard)
// ---------------------------------------------------------------------------------------------------------------

/**
 * The task inbox on the role home: h2 and description, filter pills and the search field, then the DataTable
 * (Dossier, Action, Étape, [En attente de, Direction,] En attente depuis), drawn as cards on phones like the real one.
 */
export function TaskInboxSkeleton({ supervision = false }: { supervision?: boolean }) {
  return (
    <LoadingRegion label="Chargement des dossiers en attente">
      <Card>
        <SectionHeaderSkeleton pills={3} search />
        <CardContent>
          <TableSkeleton columns={supervision ? 7 : 5} rows={5} badgeColumns={[2]} header="muted" mobileCards />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** One stacked AlertItem of the digest: icon, title, reference line, detail, meta, then its button */
function DigestAlertSkeleton({ index }: { index: number }) {
  return (
    <div className="flex h-full flex-col gap-3 rounded-md border bg-card p-4">
      <div className="flex gap-3">
        <Skeleton className="size-5 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1">
          <Skeleton className={cn('my-0.5 h-4 max-w-full rounded-full', ['w-64', 'w-56', 'w-48', 'w-60'][index % 4])} />
          {/* the reference and title on two lines, then the category, dates and wait on up to three */}
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-12 w-52 max-w-full max-sm:h-20" />
        </div>
      </div>
      <Skeleton className="ml-8 h-8 w-36" />
    </div>
  );
}

/**
 * The dashboard's "Alertes prioritaires" while the alerts load: heading with its count, description and the link to
 * the alert centre, then a row of four cards. Every role with an alert centre gets the section above its inbox, so
 * the inbox no longer jumps down when the alerts arrive.
 */
export function AlertsDigestSkeleton() {
  return (
    <LoadingRegion label="Chargement des alertes prioritaires" className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="lg:flex lg:items-center lg:gap-3">
          {/* the title and the sentence take two lines each on a phone */}
          <Skeleton className="my-1 h-5 w-72 max-w-full max-sm:h-12" />
          <Skeleton className="my-0.5 h-4 w-80 max-w-full rounded-full max-sm:h-9 max-sm:rounded-md" />
        </div>
        <Skeleton className="my-0.5 h-4 w-28 rounded-full" />
      </div>
      <div className={ALERT_STRIP}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={ALERT_STRIP_ITEM}>
            <DigestAlertSkeleton index={i} />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}

/** What each role has under its inbox; the others get a link, drawn as one line */
const ROLE_SECTIONS: Partial<Record<UserRole, DashboardSection>> = {
  ST: 'cards',
  CE: 'table',
  SB: 'table',
  SOR: 'cards',
  TP: 'cards',
};

/**
 * The whole role home: header, the priority alerts, the task inbox, then the role's own section. The route doesn't know
 * the role: it draws what nearly every role has (the alerts and the inbox); the page passes the user's.
 */
export function DashboardPageSkeleton({ role }: { role?: UserRole }) {
  const section = role && ROLE_SECTIONS[role];
  return (
    <LoadingRegion label="Chargement du tableau de bord" className={PAGE_STACK}>
      <PageHeaderSkeleton description={false} />
      {(!role || hasAlertCentre(role)) && <AlertsDigestSkeleton />}
      <TaskInboxSkeleton supervision={!!role && SUPERVISION_ROLES.includes(role)} />
      {section && <DashboardSectionSkeleton variant={section} />}
    </LoadingRegion>
  );
}

/** A dossier card of the ST follow-up grid (ProjectCard): reference, title, initiator, then three figures */
function ProjectCardSkeleton() {
  return (
    <Card className="h-full">
      <CardHeader>
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="my-1 h-5 w-full" />
        <Skeleton className="my-0.5 h-4 w-40 rounded-full" />
      </CardHeader>
      <CardContent className="space-y-2">
        {['w-32', 'w-20', 'w-28'].map(width => (
          <div key={width} className="flex items-center gap-2">
            <Skeleton className="size-4 shrink-0" />
            <Skeleton className={cn('my-0.5 h-4 rounded-full', width)} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** A column of the SM's stage board: stage name and count, then dossier cards in a muted lane */
function BoardColumnSkeleton({ cards }: { cards: number }) {
  return (
    <div className="flex w-72 shrink-0 flex-col">
      <div className="mb-2 flex items-center gap-2 px-2">
        <Skeleton className="my-1 h-4 w-32 rounded-full" />
        <Skeleton className="ml-auto h-4 w-4" />
      </div>
      <div className="flex-1 space-y-2 rounded-md bg-muted-subtle p-2">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="space-y-2 rounded-sm border bg-card p-3">
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-4 w-full rounded-full" />
            <Skeleton className="h-3 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

type DashboardSection = 'table' | 'cards' | 'board';

const SECTION_LABELS: Record<DashboardSection, string> = {
  table: 'Chargement de la liste',
  cards: 'Chargement du suivi de vos appels d’offres',
  board: 'Chargement du tableau par étape',
};

/**
 * The role's own section under the inbox, shaped like what replaces it: a DataTable (CE avis, SB engagements), the
 * ST's grid of dossier cards with its two tabs, or the SM's board of stage columns.
 */
export function DashboardSectionSkeleton({ variant }: { variant: DashboardSection }) {
  return (
    <LoadingRegion label={SECTION_LABELS[variant]}>
      <Card>
        {variant === 'table' && (
          <>
            <SectionHeaderSkeleton />
            <CardContent>
              <TableSkeleton columns={6} rows={5} badgeColumns={[4]} header="muted" mobileCards />
            </CardContent>
          </>
        )}
        {variant === 'cards' && (
          <>
            <SectionHeaderSkeleton title="w-64" pills={2} />
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <ProjectCardSkeleton key={i} />
                ))}
              </div>
            </CardContent>
          </>
        )}
        {variant === 'board' && (
          <>
            <SectionHeaderSkeleton title="w-72" pills={2} search />
            <CardContent>
              <div className="-mx-1 flex gap-4 overflow-hidden px-1 pb-3">
                {[3, 2, 2, 1].map((cards, i) => (
                  <BoardColumnSkeleton key={i} cards={cards} />
                ))}
              </div>
            </CardContent>
          </>
        )}
      </Card>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// List pages: PageHeader, then a card with the filter bar and the table
// ---------------------------------------------------------------------------------------------------------------

interface ListPageSkeletonProps {
  /** The page has a line under its title */
  description?: boolean;
  label: string;
  /** Select filters after the search field */
  filters: number;
  columns: SkeletonColumn[];
  /** Widths of the header's action buttons */
  actions?: string[];
  back?: boolean;
  /** The "Plus de filtres" row under the filters */
  more?: boolean;
  /** The page's own filter columns, as given to its FilterBar */
  filterColumns?: string;
  /**
   * The page's real header, drawn instead of its placeholder. For a header whose controls must stay usable while
   * the list loads (the SM's "Liste" / "Par étape" switch): it is left out of the busy region and never fades in.
   */
  header?: ReactNode;
}

function ListPageSkeleton({
  label,
  filters,
  columns,
  actions,
  back,
  header,
  more,
  filterColumns,
  description,
}: ListPageSkeletonProps) {
  if (header) {
    return (
      <div className={PAGE_STACK}>
        {header}
        <LoadingRegion label={label}>
          <Card>
            <CardContent>
              <FilterSkeleton filters={filters} more={more} className={filterColumns} />
              <TableSkeleton columns={columns} />
            </CardContent>
          </Card>
        </LoadingRegion>
      </div>
    );
  }
  return (
    <LoadingRegion label={label} className={PAGE_STACK}>
      <PageHeaderSkeleton back={back} actions={actions} description={description} />
      <Card>
        <CardContent>
          <FilterSkeleton filters={filters} more={more} className={filterColumns} />
          <TableSkeleton columns={columns} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

// The real tables' columns, with the same breakpoints, so the placeholder is as wide as the table that replaces it
const HIDDEN_BELOW_LG = 'hidden lg:table-cell';
const HIDDEN_BELOW_XL = 'hidden xl:table-cell';
const HIDDEN_BELOW_2XL = 'hidden 2xl:table-cell';

const DAO_COLUMNS: SkeletonColumn[] = [
  {}, // Référence
  {}, // Titre
  {}, // Direction / Division
  { badge: true }, // Étape
  { twoLines: true }, // En attente de
  { className: HIDDEN_BELOW_XL }, // Arrivée
  { className: HIDDEN_BELOW_XL }, // Dernière action
  { className: HIDDEN_BELOW_LG }, // Lancement prévu
  { align: 'right' }, // Budget
  { className: 'hidden 3xl:table-cell' }, // Traitement
  { className: 'w-10 px-2' }, // Ouvrir
];

const PROJECT_COLUMNS: SkeletonColumn[] = [
  {}, // Identifiant
  {}, // Titre
  {}, // Direction / Division
  { badge: true }, // Priorité
  {}, // Lancement prévu
  { className: HIDDEN_BELOW_XL }, // Nature des travaux
  { className: HIDDEN_BELOW_XL }, // Mode de passation
  { badge: true }, // Inscrit au PPM
  { className: HIDDEN_BELOW_2XL }, // Créé le
  { className: 'w-10 px-2' }, // Ouvrir
];

const USER_COLUMNS: SkeletonColumn[] = [
  {},
  { badge: true },
  {},
  {},
  { align: 'right' },
  { className: 'w-10 px-2' }, // Ouvrir
];

/**
 * /daos. Supervisors (Admin, SM, Consultant) filter by direction, division, stage and project; the ST has no
 * direction filter (division shows for everyone with more than one division to pick from),
 * a back button and, with a project access, "Nouveau DAO". The route's loading.tsx doesn't know the role and draws
 * the supervisor's page; the page itself passes the user's.
 */
export function DaosPageSkeleton({
  st = false,
  canCreate = false,
  header,
}: {
  st?: boolean;
  canCreate?: boolean;
  header?: ReactNode;
}) {
  return (
    <ListPageSkeleton
      label="Chargement des appels d’offres"
      // Direction, division, étape, projet, en attente de, situation; the ST has no direction filter
      filters={st ? 5 : 6}
      more
      filterColumns="lg:grid-cols-4 xl:grid-cols-4"
      columns={DAO_COLUMNS}
      description={st}
      actions={canCreate ? ['w-28', 'w-36'] : ['w-28']}
      header={header}
    />
  );
}

/** /daos?vue=etapes: header with the « Liste » / « Par étape » switch, then the board */
export function StageBoardPageSkeleton({ header }: { header?: ReactNode }) {
  return (
    <LoadingRegion label="Chargement du tableau par étape" className={PAGE_STACK}>
      {header ?? <PageHeaderSkeleton actions={['w-52']} />}
      <DashboardSectionSkeleton variant="board" />
    </LoadingRegion>
  );
}

/** /projects-cadres: search, direction (Admin / Consultant), division, priority; no export */
export function ProjectsCadresPageSkeleton({ supervisor = true }: { supervisor?: boolean }) {
  return <ListPageSkeleton label="Chargement des projets" filters={supervisor ? 7 : 6} columns={PROJECT_COLUMNS} />;
}

/** The projects table alone, while the first page of results loads under the filters */
export function ProjectsCadresTableSkeleton() {
  return (
    <LoadingRegion label="Chargement des projets">
      <TableSkeleton columns={PROJECT_COLUMNS} rows={5} />
    </LoadingRegion>
  );
}

/** /users: search, role, direction, division, account status; "Réinitialiser un mot de passe" and "Créer un utilisateur" */
export function UsersPageSkeleton({ canManage = true }: { canManage?: boolean }) {
  return (
    <ListPageSkeleton
      label="Chargement des utilisateurs"
      filters={4}
      columns={USER_COLUMNS}
      description={false}
      actions={canManage ? ['w-64', 'w-48'] : []}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Process overview (/overview)
// ---------------------------------------------------------------------------------------------------------------

/** Direction, division, total, then one count per stage */
const PROCESS_COLUMNS: SkeletonColumn[] = [
  {},
  {},
  { align: 'center' },
  ...STAGES.map((): SkeletonColumn => ({ align: 'center' })),
];

/** The process table's rows, while the summary loads under the real header and filter bar */
export function ProcessTableSkeleton() {
  return (
    <LoadingRegion label="Chargement du suivi des processus">
      <TableSkeleton columns={PROCESS_COLUMNS} rows={8} />
    </LoadingRegion>
  );
}

export function OverviewPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du suivi des processus" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-28']} />
      <Card>
        <CardContent>
          {/* Direction, division, phase, planned launch year, project */}
          <FilterSkeleton filters={5} search={false} />
          <TableSkeleton columns={PROCESS_COLUMNS} rows={8} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------------------------------------------

/** /reports/delais: header, three KPI cards, then the table card with its inline filters and print button */
export function ReportsPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du rapport" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-28']} />
      <KpiGridSkeleton count={3} />
      <Card>
        <CardTitleSkeleton title="w-72" />
        <CardContent>
          <FilterSkeleton filters={5} className="md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" />
          <TableSkeleton columns={6} badgeColumns={[5]} header="muted" />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** The recent-activity card of /reports: avatar, action and author lines */
export function ActivityCardSkeleton() {
  return (
    <Card>
      <CardTitleSkeleton title="w-40" />
      <CardContent className="space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-start gap-4">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="grid flex-1 gap-1">
              <Skeleton className="my-0.5 h-4 w-48 max-w-full rounded-full" />
              <Skeleton className="my-0.5 h-4 w-full max-w-sm rounded-full" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** The figures and the two charts of /reports, in their 3 / 2 grid */
export function OverviewFiguresSkeleton() {
  return (
    <>
      <KpiGridSkeleton trend />
      <div className="grid gap-4 lg:grid-cols-5">
        <ChartCardSkeleton className="lg:col-span-3" bars={7} />
        <ChartCardSkeleton className="lg:col-span-2" bars={5} />
      </div>
    </>
  );
}

/** /reports: the overview's header (direction filter on the right), figures, charts and recent activity */
export function ReportsOverviewSkeleton() {
  return (
    <LoadingRegion label="Chargement de la vue d’ensemble" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-56']} />
      <div className={PAGE_STACK}>
        <OverviewFiguresSkeleton />
        <ActivityCardSkeleton />
      </div>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// DAO page
// ---------------------------------------------------------------------------------------------------------------

/** Which panel a DAO page opens on: the Action panel for the roles that act on it, the Dossier for Admin / Consultant */
export type DaoPanel = 'action' | 'dossier';

export const daoPanelFor = (role?: string): DaoPanel =>
  role === 'Admin' || role === 'Consultant' ? 'dossier' : 'action';

/** The DAO tab bar (DaoTabsList): the muted strip, one cell per tab, the first one selected */
function DaoTabsSkeleton({ tabs }: { tabs: number }) {
  const columns = DAO_TAB_COLUMNS[tabs] ?? 'grid-cols-2';
  return (
    <div className={cn('grid min-h-10 w-full gap-1 rounded-md bg-muted p-1', columns)}>
      {Array.from({ length: tabs }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'flex h-10 items-center justify-center rounded-sm',
            i === 0 && 'bg-card shadow-sm ring-1 ring-input'
          )}
        >
          {/* Darker than a plain bar: the strip itself is bg-muted, which would hide the labels of the other tabs */}
          <Skeleton className={cn('h-3 rounded-full', i > 0 && 'bg-border', ['w-16', 'w-20', 'w-24', 'w-20'][i % 4])} />
        </div>
      ))}
    </div>
  );
}

/** The Action tab's ActionPanel: badge and documents link, task title and instruction, a list of steps, "Et ensuite ?" */
function ActionPanelSkeleton() {
  return (
    <div className="min-w-0 rounded-lg border bg-card">
      <div className="flex flex-col gap-3 p-4 sm:p-6 sm:pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-6 w-24 rounded-sm" />
          <Skeleton className="my-0.5 h-4 w-40 rounded-full" />
        </div>
        <div className="space-y-1">
          <Skeleton className="my-1 h-5 w-full max-w-md" />
          <Skeleton className="my-0.5 h-4 w-full max-w-xl rounded-full" />
        </div>
      </div>
      <div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
        <Skeleton className="my-0.5 h-5 w-56 max-w-full" />
        <div className="divide-y rounded-md border">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex h-9 items-center gap-3 px-3">
              <Skeleton className="size-4 shrink-0 rounded-full" />
              <Skeleton className={cn('h-4 rounded-full', ['w-48', 'w-56', 'w-44', 'w-52', 'w-40'][i])} />
            </div>
          ))}
        </div>
        <div className="space-y-2 rounded-md border border-dashed p-3 sm:p-4">
          <Skeleton className="my-0.5 h-4 w-24 rounded-full" />
          <Skeleton className="my-0.5 h-4 w-full max-w-2xl rounded-full" />
        </div>
      </div>
    </div>
  );
}

/** The Dossier tab's "Informations du dossier" card: the five fact tiles, the fields under them, the documents */
function DossierPanelSkeleton() {
  return (
    <Card>
      <CardTitleSkeleton title="w-56" />
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2 rounded-md border bg-muted-subtle p-3">
              <Skeleton className="h-3 w-20 rounded-full" />
              <Skeleton className="my-0.5 h-4 w-28 max-w-full rounded-full" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="my-0.5 h-4 w-32 rounded-full" />
              <Skeleton className="my-0.5 h-4 w-48 max-w-full rounded-full" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <Skeleton className="my-1 h-5 w-64 max-w-full" />
          <div className="divide-y rounded-md border">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2 p-3">
                <div className="flex items-center gap-2">
                  <Skeleton className={cn('h-4 rounded-full', ['w-44', 'w-56', 'w-64'][i])} />
                  <Skeleton className="h-6 w-20 rounded-sm" />
                </div>
                <Skeleton className="h-3 w-28 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * The body of a DAO under its stage tracker, while the role's view loads: the tab bar, then the tab it opens on
 * (the Action panel, or the Dossier for Admin / Consultant). Every role has four tabs when it can read the history.
 */
export function DaoViewSkeleton({
  panel = 'action',
  tabs = 4,
  immediate = false,
}: {
  panel?: DaoPanel;
  tabs?: number;
  /** Takes over from the page skeleton: no fade-in, which blanked the tabs for a moment */
  immediate?: boolean;
}) {
  return (
    <LoadingRegion label="Chargement du dossier" immediate={immediate}>
      <DaoTabsSkeleton tabs={tabs} />
      <div className="mt-3">{panel === 'dossier' ? <DossierPanelSkeleton /> : <ActionPanelSkeleton />}</div>
    </LoadingRegion>
  );
}

/**
 * Stage rows of each phase box. A dossier shows the phases it can reach: the SIGAO circuit ends at contractualisation,
 * so most show two (Préparation: 5 stages, Passation: 3), side by side from md.
 */
const PHASE_STAGE_COUNTS = [5, 3];

/**
 * The stage tracker card (LifecycleTracker, full): heading and summary, then, unless `collapsed` (the DAO page folds
 * it to its heading), the phase boxes and the notes under them
 */
function LifecycleTrackerSkeleton({ collapsed = false }: { collapsed?: boolean }) {
  const heading = (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <Skeleton className="my-1 h-4 w-44" />
      <Skeleton className="my-0.5 h-4 w-64 max-w-full rounded-full" />
    </div>
  );
  if (collapsed) return heading;
  return (
    <div className="space-y-2">
      {heading}
      <div className="grid gap-2 md:grid-cols-2">
        {PHASE_STAGE_COUNTS.map((stages, phase) => (
          <div key={phase} className="min-w-0 rounded-md border px-3 py-2">
            <div className="flex h-5 items-center gap-2">
              <Skeleton className="size-5 shrink-0 rounded-full" />
              <Skeleton className="h-4 w-44 max-w-full rounded-full" />
              <Skeleton className="ml-auto h-3 w-6 rounded-full" />
            </div>
            <div className="mt-1">
              {Array.from({ length: stages }).map((_, i) => (
                <div key={i} className="flex h-7 items-center gap-2">
                  <Skeleton className="size-4 shrink-0 rounded-full" />
                  <Skeleton className={cn('h-3 rounded-full', ['w-28', 'w-36', 'w-24', 'w-32', 'w-28'][i % 5])} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-0.5">
        <Skeleton className="my-0.5 h-3 w-80 max-w-full rounded-full" />
        <Skeleton className="my-0.5 h-3 w-96 max-w-full rounded-full" />
      </div>
    </div>
  );
}

/**
 * A whole DAO page: breadcrumbs, back button, title and reference, status strip, stage tracker, then the tab bar and
 * the panel the role opens on
 */
export function DaoDetailSkeleton({ panel = 'action' }: { panel?: DaoPanel }) {
  return (
    <LoadingRegion label="Chargement du dossier" className={PAGE_STACK}>
      <div className="space-y-4">
        <div className="space-y-2">
          <Skeleton className="my-0.5 h-4 w-40 rounded-full" />
          <div className="flex items-start gap-3 md:gap-4">
            <Skeleton className="size-10 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <Skeleton className="my-0.5 h-7 w-full max-w-2xl md:my-1" />
            </div>
          </div>
        </div>
        {/* the status strip: its heading line, one holder per line, the last action */}
        <div className="space-y-2">
          <div className="rounded-lg border bg-card">
            <div className="flex flex-wrap items-center gap-3 border-b px-4 py-2">
              <Skeleton className="my-0.5 h-5 w-40" />
              <Skeleton className="h-6 w-28 rounded-sm" />
              <Skeleton className="h-4 w-48 max-w-full rounded-full" />
            </div>
            <div className="px-4 py-3">
              <StatusStripBodySkeleton />
            </div>
          </div>
          <Card>
            <CardContent className="px-4 py-3 first:pt-3 sm:px-4 sm:py-3 sm:first:pt-3">
              <LifecycleTrackerSkeleton collapsed />
            </CardContent>
          </Card>
        </div>
      </div>
      <DaoViewSkeleton panel={panel} />
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Forms and detail pages
// ---------------------------------------------------------------------------------------------------------------

/** A create / edit page: back button and heading, then the form in a card with its title */
export function FormPageSkeleton({ label, fields = 8 }: { label: string; fields?: number }) {
  return (
    <LoadingRegion label={label} className={PAGE_STACK}>
      <PageHeaderSkeleton back />
      <FormCardSkeleton fields={fields} />
    </LoadingRegion>
  );
}

/** The form card alone (CardTitle, description, fields in two columns, buttons), under a page's real header */
export function FormCardSkeleton({ fields = 8, columns = 2 }: { fields?: number; columns?: 2 | 3 }) {
  return (
    <Card>
      <CardTitleSkeleton />
      <CardContent>
        <FormSkeleton fields={fields} columns={columns} />
      </CardContent>
    </Card>
  );
}

/** The DAOs of a project: Référence, Titre, Étape, Documents, Budget (the same order as /daos) */
export function AssociatedDaosTableSkeleton() {
  return (
    <TableSkeleton
      // Référence, Titre, Étape, En attente de, Lancement prévu, Documents, Budget
      columns={[
        {},
        {},
        { badge: true },
        { twoLines: true },
        { className: HIDDEN_BELOW_LG },
        { className: 'hidden sm:table-cell' },
        { align: 'right' },
        { className: 'w-10 px-2' },
      ]}
      rows={4}
      header="card"
    />
  );
}

export function ProjectCadreDetailSkeleton() {
  return (
    <LoadingRegion label="Chargement du projet" className={PAGE_STACK}>
      {/* the line under the title: the project's reference */}
      <PageHeaderSkeleton back actions={['w-60']} />
      <Card>
        <CardTitleSkeleton title="w-48" description={false} />
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:flex xl:justify-between">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-1">
                <Skeleton className="my-0.5 h-4 w-24 rounded-full" />
                <Skeleton className="my-0.5 h-4 w-32 rounded-full" />
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <Skeleton className="my-1 h-4 w-24 rounded-full" />
            <Skeleton className="my-0.5 h-4 w-full max-w-2xl rounded-full" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardTitleSkeleton />
        <CardContent>
          <AssociatedDaosTableSkeleton />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** One "Informations du compte" entry: label (text-sm) and value (text-sm, medium) */
function ProfileField({ value = 'w-40', pill = false }: { value?: string; pill?: boolean }) {
  return (
    <div className="space-y-1">
      <Skeleton className="my-0.5 h-4 w-20 rounded-full" />
      {pill ? (
        <Skeleton className="h-6 w-16 rounded-sm" />
      ) : (
        <Skeleton className={cn('my-0.5 h-4 rounded-full', value)} />
      )}
    </div>
  );
}

/** Account details and project access below the password action. */
export function ProfilePageSkeleton() {
  return (
    <LoadingRegion label="Chargement de votre profil" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-56']} />
      <Card>
        <CardTitleSkeleton title="w-52" description={false} />
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            <ProfileField value="w-48" />
            <ProfileField value="w-52" />
            <ProfileField value="w-40" />
            <ProfileField pill />
            <ProfileField value="w-52 max-sm:h-9 max-sm:rounded-md" />
            <ProfileField value="w-48" />
          </div>
          <div className="space-y-2">
            <Skeleton className="my-1 h-4 w-36 rounded-full" />
            <Skeleton className="my-0.5 h-4 w-96 max-w-full rounded-full max-sm:h-9 max-sm:rounded-md" />
          </div>
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Alert centre (/alertes)
// ---------------------------------------------------------------------------------------------------------------

/** One AlertItem: severity rail, icon, title, reference line, meta line, and the "Ouvrir" button */
function AlertRowSkeleton({ index }: { index: number }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border bg-card p-4 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 gap-3">
        <Skeleton className="mt-1 size-5 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-1">
          <Skeleton className={cn('my-0.5 h-4 max-w-full rounded-full', ['w-72', 'w-56', 'w-80', 'w-64'][index % 4])} />
          <Skeleton className="my-0.5 h-4 w-full max-w-lg rounded-full" />
          <Skeleton className="my-0.5 h-3 w-48 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-9 w-20 shrink-0 self-start sm:ml-auto" />
    </div>
  );
}

/** The five kinds of alert: count and name, description, icon */
function AlertTilesSkeleton() {
  return (
    <div className={ALERT_TILES}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={cn('flex items-start gap-3 rounded-lg border bg-card p-3', ALERT_TILE)}>
          <div className="min-w-0 flex-1">
            <Skeleton className="my-1 h-5 w-32 max-w-full" />
            <Skeleton className="my-0.5 h-3 w-full rounded-full" />
          </div>
          <Skeleton className="size-8 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function AlertGroupSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      <Skeleton className="my-1 h-5 w-40" />
      {Array.from({ length: rows }).map((_, i) => (
        <AlertRowSkeleton key={i} index={i} />
      ))}
    </div>
  );
}

/** What the real page header introduces while the alerts load: the tiles, the filters, then a severity group */
export function AlertsListSkeleton({ supervision = false }: { supervision?: boolean }) {
  return (
    <LoadingRegion label="Chargement des alertes" className={PAGE_STACK}>
      <AlertTilesSkeleton />
      <div>
        <FilterSkeleton filters={supervision ? 4 : 2} className={supervision ? undefined : 'xl:grid-cols-3'} />
        <AlertGroupSkeleton />
      </div>
    </LoadingRegion>
  );
}

/** /alertes: header with the refresh button, the five category tiles, the filter bar, then the alerts */
export function AlertsPageSkeleton() {
  return (
    <LoadingRegion label="Chargement des alertes" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-28']} />
      <AlertTilesSkeleton />
      <div>
        <FilterSkeleton filters={2} className="xl:grid-cols-3" />
        <AlertGroupSkeleton />
      </div>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Administration (/admin/journal, /admin/organisation)
// ---------------------------------------------------------------------------------------------------------------

/** Date, Auteur (name and role), Opération (label and domain), Élément, Détails */
const AUDIT_COLUMNS: SkeletonColumn[] = [{}, { twoLines: true }, { twoLines: true }, {}, {}];

/** The audit table's rows, while a page of events loads under the real filters */
export function AuditTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <LoadingRegion label="Chargement du journal">
      <TableSkeleton columns={AUDIT_COLUMNS} rows={rows} />
    </LoadingRegion>
  );
}

/** /admin/journal: header, then the card with the five filters and the events table */
export function AuditJournalPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du journal d’audit" className={PAGE_STACK}>
      <PageHeaderSkeleton />
      <Card>
        <CardContent>
          <FilterSkeleton filters={4} />
          <TableSkeleton columns={AUDIT_COLUMNS} rows={8} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** /admin/consultation: header with its three actions, the figures, the two tabs, then the filtered table */
export function ConsultationReviewPageSkeleton() {
  return (
    <LoadingRegion label="Chargement des contributions" className={PAGE_STACK}>
      <PageHeaderSkeleton breadcrumbs actions={['w-64', 'w-32', 'w-52']} />
      <div className="space-y-2">
        <Skeleton className="h-36 rounded-lg lg:h-18" />
        <Skeleton className="h-5 w-96 max-w-full rounded-full" />
      </div>
      <Skeleton className="h-10 w-80 max-w-full" />
      <Card>
        <CardContent>
          <FilterSkeleton filters={8} />
          <TableSkeleton
            columns={[
              { twoLines: true },
              { twoLines: true },
              {},
              {},
              { badge: true },
              { badge: true },
              { className: 'w-10 px-2' },
            ]}
            rows={8}
          />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** /consultation: header, the progress line, then a step's card with its questions */
export function ConsultationPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du questionnaire" className={PAGE_STACK}>
      <PageHeaderSkeleton />
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-4 w-48 rounded-full" />
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-4 w-40 rounded-full" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-56 rounded-full" />
          </CardHeader>
          <CardContent>
            <FormSkeleton fields={4} />
          </CardContent>
        </Card>
      </div>
    </LoadingRegion>
  );
}

/** The direction cards, each with its divisions and the "Ajouter une division" button */
export function DirectionCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <LoadingRegion label="Chargement de l’organisation" className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: count }).map((_, card) => (
        <Card key={card}>
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton className="size-8 shrink-0" />
              <Skeleton className={cn('my-0.5 h-5 max-w-full', ['w-64', 'w-48', 'w-56', 'w-72'][card % 4])} />
            </div>
            <div className="flex shrink-0 gap-1">
              <Skeleton className="size-9" />
              <Skeleton className="size-9" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div>
              {Array.from({ length: 3 }).map((_, row) => (
                <div key={row} className="flex items-center justify-between gap-3 py-1 pl-8">
                  <Skeleton className={cn('my-0.5 h-4 rounded-full', ['w-40', 'w-52', 'w-32'][(row + card) % 3])} />
                  <div className="flex shrink-0 gap-1">
                    <Skeleton className="size-9" />
                    <Skeleton className="size-9" />
                  </div>
                </div>
              ))}
            </div>
            <Skeleton className="h-9 w-44" />
          </CardContent>
        </Card>
      ))}
    </LoadingRegion>
  );
}

/** /admin/organisation: header with "Nouvelle direction", then the direction cards */
export function OrganisationPageSkeleton() {
  return (
    <LoadingRegion label="Chargement de l’organisation" className={PAGE_STACK}>
      <PageHeaderSkeleton actions={['w-44']} />
      <DirectionCardsSkeleton />
    </LoadingRegion>
  );
}

/** /admin/calendrier: header, then the thresholds and holidays cards */
export function WorkCalendarPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du calendrier" className={PAGE_STACK}>
      <PageHeaderSkeleton />
      <Card>
        <CardTitleSkeleton title="w-56" />
        <CardContent>
          <TableSkeleton columns={[{}, {}, {}, { align: 'right' }]} rows={8} />
        </CardContent>
      </Card>
      <Card>
        <CardTitleSkeleton title="w-40" />
        <CardContent className="space-y-6">
          <Skeleton className="h-18 w-full" />
          <TableSkeleton columns={4} rows={5} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** /reports/goulets: header with the period, then the report's table cards */
export function BottlenecksPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du rapport" className={PAGE_STACK}>
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={3} />
      {[6, 5, 8].map((rows, i) => (
        <Card key={i}>
          <CardTitleSkeleton title="w-72" />
          <CardContent>
            <TableSkeleton columns={6} rows={rows} />
          </CardContent>
        </Card>
      ))}
    </LoadingRegion>
  );
}
