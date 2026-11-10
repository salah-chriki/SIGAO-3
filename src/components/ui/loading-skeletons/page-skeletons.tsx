import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { STAGES } from '@/lib/organization';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from './loading-region';
import {
  CardTitleSkeleton,
  ChartCardSkeleton,
  FilterSkeleton,
  FormSkeleton,
  KpiGridSkeleton,
  LabelSkeleton,
  PageHeaderSkeleton,
  SectionHeaderSkeleton,
  TableSkeleton,
  type SkeletonColumn,
} from './building-blocks';

// One skeleton per page, shaped like that page. Pages inside an app layout (header + padded <main>) render only
// their content here; the full-screen pages (sign-in, password) bring their own centred frame.

// ---------------------------------------------------------------------------------------------------------------
// Full-screen pages
// ---------------------------------------------------------------------------------------------------------------

const AUTH_FRAME = 'flex min-h-screen flex-col items-center justify-center bg-background p-4';

interface AuthCardSkeletonProps {
  label: string;
  /** Input fields in the form */
  fields: number;
  /** The page's icon, shown for real since it never changes; the ONSSA logo when omitted */
  icon?: LucideIcon;
  /** Links under the card (sign-in page) */
  footer?: boolean;
  /** A button below the card (back to user management) */
  trailingButton?: boolean;
}

/** The centred card of the sign-in and password pages */
export function AuthCardSkeleton({ label, fields, icon: Icon, footer = false, trailingButton = false }: AuthCardSkeletonProps) {
  return (
    <LoadingRegion label={label} className={AUTH_FRAME}>
      <Card className="w-full max-w-md border-primary-border shadow-lg">
        <CardHeader className="pb-6 text-center">
          <div className="mx-auto mb-4">
            {Icon ? (
              <Icon className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
            ) : (
              <Image src="/images/onssa.png" alt="" width={150} height={150} className="mx-auto object-contain" priority />
            )}
          </div>
          <div className="space-y-2">
            <Skeleton className="mx-auto h-6 w-48" />
            <Skeleton className="mx-auto h-4 w-64 max-w-full" />
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="space-y-6">
            {Array.from({ length: fields }).map((_, i) => (
              <div key={i} className="space-y-2">
                <LabelSkeleton />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
        </CardContent>
        {footer && (
          <div className="space-y-2 border-t p-6 pt-4">
            <Skeleton className="mx-auto h-4 w-32" />
            <Skeleton className="mx-auto h-4 w-64 max-w-full" />
          </div>
        )}
      </Card>
      {trailingButton && <Skeleton className="mt-4 h-10 w-72 max-w-full" />}
    </LoadingRegion>
  );
}

/** The ONSSA splash shown while the app decides where to send the user (home redirect, right after sign-in) */
export function SplashSkeleton({ label = 'Chargement de SIGAO' }: { label?: string }) {
  return (
    <LoadingRegion
      label={label}
      className="flex min-h-screen w-full flex-col items-center justify-center bg-gradient-to-br from-background to-muted p-4"
    >
      <Card className="w-full max-w-md border-primary-border shadow-lg">
        <CardContent className="flex flex-col items-center space-y-6 p-8 sm:p-8">
          <Image src="/images/onssa.png" alt="ONSSA" width={150} height={150} className="mx-auto object-contain" priority />
          <div className="w-full space-y-3 pt-2">
            <Skeleton className="mx-auto h-3 w-5/6" />
            <Skeleton className="mx-auto h-3 w-4/6" />
          </div>
        </CardContent>
      </Card>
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
          <TableSkeleton columns={supervision ? 6 : 4} rows={5} badgeColumns={[2]} header="muted" mobileCards />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** The whole role home: header, then the task inbox (the role's own section below it loads on its own) */
export function DashboardPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du tableau de bord" className="space-y-8">
      <PageHeaderSkeleton />
      <TaskInboxSkeleton />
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
      <div className="mb-3 flex items-center gap-2 px-1">
        <Skeleton className="my-1 h-4 w-32 rounded-full" />
        <Skeleton className="h-6 w-6 rounded-full" />
      </div>
      <div className="flex-1 space-y-3 rounded-lg bg-muted-subtle p-3">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="space-y-2 rounded-md border bg-card p-3">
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
              <TableSkeleton columns={5} rows={5} badgeColumns={[4]} header="muted" mobileCards />
            </CardContent>
          </>
        )}
        {variant === 'cards' && (
          <>
            <SectionHeaderSkeleton title="w-64" pills={2} />
            <CardContent>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
  label: string;
  /** Select filters after the search field */
  filters: number;
  showExport: boolean;
  columns: SkeletonColumn[];
  /** Widths of the header's action buttons */
  actions?: string[];
  back?: boolean;
  /**
   * The page's real header, drawn instead of its placeholder. For a header whose controls must stay usable while
   * the list loads (the SM's "Liste" / "Par étape" switch): it is left out of the busy region and never fades in.
   */
  header?: ReactNode;
}

function ListPageSkeleton({ label, filters, showExport, columns, actions, back, header }: ListPageSkeletonProps) {
  if (header) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingRegion label={label}>
          <Card>
            <CardContent className="pt-4 sm:pt-6">
              <FilterSkeleton filters={filters} showExport={showExport} />
              <TableSkeleton columns={columns} />
            </CardContent>
          </Card>
        </LoadingRegion>
      </div>
    );
  }
  return (
    <LoadingRegion label={label} className="space-y-6">
      <PageHeaderSkeleton back={back} actions={actions} />
      <Card>
        <CardContent className="pt-4 sm:pt-6">
          <FilterSkeleton filters={filters} showExport={showExport} />
          <TableSkeleton columns={columns} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

// The real tables' columns, with the same breakpoints, so the placeholder is as wide as the table that replaces it
const HIDDEN_BELOW_XL = 'hidden xl:table-cell';
const HIDDEN_BELOW_2XL = 'hidden 2xl:table-cell';

const DAO_COLUMNS: SkeletonColumn[] = [
  {}, // Référence
  {}, // Titre
  { className: HIDDEN_BELOW_2XL }, // Projet
  {}, // Initiateur
  { twoLines: true }, // Direction / Division
  { badge: true }, // Étape actuelle
  {}, // Date prévue
  { className: HIDDEN_BELOW_2XL }, // Lots
  { className: HIDDEN_BELOW_2XL }, // Documents
  { align: 'right' }, // Budget
  { className: HIDDEN_BELOW_2XL }, // Créé le
];

const PROJECT_COLUMNS: SkeletonColumn[] = [
  {}, // Identifiant
  {}, // Titre
  { twoLines: true }, // Direction / Division
  { badge: true, align: 'center' }, // Priorité
  { align: 'center' }, // Date prévue
  { className: HIDDEN_BELOW_XL }, // Nature des travaux
  { className: HIDDEN_BELOW_XL, align: 'center' }, // Mode de passation
  { badge: true, align: 'center' }, // Projet PPM
  { className: HIDDEN_BELOW_2XL, align: 'center' }, // Créé le
];

const USER_COLUMNS: SkeletonColumn[] = [{}, { badge: true }, {}, {}, { align: 'right' }];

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
      filters={st ? 3 : 4}
      showExport={false}
      columns={DAO_COLUMNS}
      actions={canCreate ? ['w-28', 'w-36'] : ['w-28']}
      header={header}
    />
  );
}

/** /projects-cadres: search, direction (Admin / Consultant), division, priority; no export */
export function ProjectsCadresPageSkeleton({ supervisor = true }: { supervisor?: boolean }) {
  return (
    <ListPageSkeleton
      label="Chargement des projets"
      filters={supervisor ? 3 : 2}
      showExport={false}
      columns={PROJECT_COLUMNS}
    />
  );
}

/** The projects table alone, while the first page of results loads under the filters */
export function ProjectsCadresTableSkeleton() {
  return (
    <LoadingRegion label="Chargement des projets">
      <TableSkeleton columns={PROJECT_COLUMNS} rows={5} />
    </LoadingRegion>
  );
}

/** /users: search, role, direction, division; "Réinitialiser un mot de passe" and "Créer un utilisateur" */
export function UsersPageSkeleton({ canManage = true }: { canManage?: boolean }) {
  return (
    <ListPageSkeleton
      label="Chargement des utilisateurs"
      filters={3}
      showExport={false}
      columns={USER_COLUMNS}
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
    <LoadingRegion label="Chargement du suivi des processus" className="space-y-6">
      <PageHeaderSkeleton />
      <Card>
        <CardContent className="space-y-6 pt-4 sm:pt-6">
          <div className="flex flex-col items-center justify-between gap-4 rounded-lg border bg-muted-subtle p-4 md:flex-row">
            <div className="flex w-full min-w-0 items-center gap-4 md:w-auto">
              <Skeleton className="size-5 shrink-0" />
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <LabelSkeleton className="w-16" />
                <Skeleton className="h-10 w-full md:w-72" />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 w-28" />
            </div>
          </div>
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
    <LoadingRegion label="Chargement du rapport" className="space-y-6">
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={3} />
      <Card>
        <CardTitleSkeleton title="w-72" />
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-col items-center justify-between gap-4 rounded-lg border bg-muted-subtle p-4 md:flex-row">
            <div className="flex flex-wrap items-center gap-4">
              {['w-48', 'w-72', 'w-40'].map(width => (
                <div key={width} className="flex items-center gap-2">
                  <LabelSkeleton className="w-20" />
                  <Skeleton className={cn('h-10 max-w-full', width)} />
                </div>
              ))}
            </div>
            <Skeleton className="h-10 w-28 md:ml-auto" />
          </div>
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
      <KpiGridSkeleton />
      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCardSkeleton className="lg:col-span-3" bars={7} />
        <ChartCardSkeleton className="lg:col-span-2" bars={5} />
      </div>
    </>
  );
}

/** /reports: the overview's header (direction filter on the right), figures, charts and recent activity */
export function ReportsOverviewSkeleton() {
  return (
    <LoadingRegion label="Chargement de la vue d’ensemble" className="space-y-6">
      <PageHeaderSkeleton actions={['w-56']} />
      <div className="space-y-6">
        <OverviewFiguresSkeleton />
        <ActivityCardSkeleton />
      </div>
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// DAO page
// ---------------------------------------------------------------------------------------------------------------

/** The body of a DAO under its header: the role's view (summary, documents, actions) */
export function DaoViewSkeleton() {
  return (
    <LoadingRegion label="Chargement du dossier" className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardTitleSkeleton title="w-48" description={false} />
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-3 w-24 rounded-full" />
                <Skeleton className="h-4 w-40 max-w-full rounded-full" />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardTitleSkeleton title="w-40" description={false} />
          <CardContent className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 rounded border p-3">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-3 w-20" />
                </div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card className="h-fit">
        <CardTitleSkeleton title="w-36" description={false} />
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="h-4 w-4/5 rounded-full" />
          <Skeleton className="mt-2 h-10 w-full" />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** Stages per phase of the lifecycle tracker (lib/lifecycle-phases), so each phase box has its real height */
const PHASE_STAGE_COUNTS = [5, 3, 2, 2];

/** The lifecycle tracker: four phase boxes (title, dates, one line per stage) separated by chevrons */
function LifecycleTrackerSkeleton() {
  return (
    <div className="-mx-1 flex items-stretch justify-between gap-2 overflow-hidden p-1">
      {PHASE_STAGE_COUNTS.map((stages, phase) => (
        <div key={phase} className="contents">
          <div className="min-w-56 flex-1 rounded-lg border px-3 py-3">
            <Skeleton className="my-px h-4 w-40 max-w-full rounded-full" />
            <Skeleton className="mt-1.5 h-3 w-24 rounded-full" />
            <div className="mt-2 space-y-1">
              {Array.from({ length: stages }).map((_, i) => (
                <div key={i} className="flex h-5 items-center gap-2">
                  <Skeleton className="size-3.5 shrink-0 rounded-full" />
                  <Skeleton className={cn('h-3 rounded-full', ['w-28', 'w-32', 'w-24'][i % 3])} />
                </div>
              ))}
            </div>
          </div>
          {phase < PHASE_STAGE_COUNTS.length - 1 && <div className="w-4 shrink-0" />}
        </div>
      ))}
    </div>
  );
}

/** A whole DAO page: back button, title and reference, status strip, stage tracker, then the role's view */
export function DaoDetailSkeleton() {
  return (
    <LoadingRegion label="Chargement du dossier" className="space-y-6 md:space-y-8">
      <div className="space-y-4">
        <div className="flex items-start gap-3 md:gap-4">
          <Skeleton className="size-10 shrink-0" />
          <div className="min-w-0 flex-1 space-y-1">
            <Skeleton className="my-0.5 h-7 w-full max-w-2xl md:my-1" />
            <Skeleton className="h-6 w-40 rounded-full" />
          </div>
        </div>
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 md:flex-row md:items-start md:justify-between md:gap-6">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
            <Skeleton className="h-6 w-28 shrink-0 rounded-full" />
            <Skeleton className="my-0.5 h-4 w-64 max-w-full rounded-full" />
          </div>
          <Skeleton className="my-0.5 h-4 w-32 rounded-full" />
        </div>
      </div>
      <Card>
        <CardContent className="p-4 md:p-6">
          <LifecycleTrackerSkeleton />
        </CardContent>
      </Card>
      <DaoViewSkeleton />
    </LoadingRegion>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Forms and detail pages
// ---------------------------------------------------------------------------------------------------------------

/** A create / edit page: back button and heading, then the form in a card with its title */
export function FormPageSkeleton({ label, fields = 8 }: { label: string; fields?: number }) {
  return (
    <LoadingRegion label={label} className="space-y-6">
      <PageHeaderSkeleton back />
      <FormCardSkeleton fields={fields} />
    </LoadingRegion>
  );
}

/** The form card alone (CardTitle, description, fields in two columns, buttons), under a page's real header */
export function FormCardSkeleton({ fields = 8 }: { fields?: number }) {
  return (
    <Card>
      <CardTitleSkeleton />
      <CardContent>
        <FormSkeleton fields={fields} columns={2} />
      </CardContent>
    </Card>
  );
}

/** The DAOs of a project: Référence, Titre, Initiateur, Documents, Étape, Budget */
export function AssociatedDaosTableSkeleton() {
  return (
    <TableSkeleton
      columns={[{}, {}, { twoLines: true }, {}, { badge: true }, { align: 'right' }]}
      rows={4}
      header="card"
    />
  );
}

export function ProjectCadreDetailSkeleton() {
  return (
    <LoadingRegion label="Chargement du projet" className="space-y-6">
      <PageHeaderSkeleton back actions={['w-60']} />
      <Card>
        <CardTitleSkeleton title="w-48" description={false} />
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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

function ProfileField({ value = 'w-32', pill = false }: { value?: string; pill?: boolean }) {
  return (
    <div className="space-y-2">
      <Skeleton className="h-4 w-20" />
      <Skeleton className={pill ? 'h-6 w-20 rounded-full' : `h-4 ${value}`} />
    </div>
  );
}

export function ProfilePageSkeleton() {
  return (
    <LoadingRegion
      label="Chargement de votre profil"
      className="space-y-6"
    >
      <div className="space-y-2">
        <Skeleton className="h-8 w-40 md:h-9" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="flex w-full flex-col gap-6 md:flex-row md:items-start">
        <Card className="flex-shrink-0 md:w-1/3">
          <CardHeader className="flex flex-col items-center">
            <Skeleton className="mb-4 h-24 w-24 rounded-full" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mt-2 h-5 w-16 rounded-full" />
          </CardHeader>
          <CardContent className="space-y-4">
            {['w-40', 'w-28', 'w-24'].map(width => (
              <div key={width} className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 rounded-full" />
                <Skeleton className={`h-4 ${width}`} />
              </div>
            ))}
            <Separator className="my-2" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
        <Card className="md:w-2/3">
          <CardHeader className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <Skeleton className="h-5 w-32" />
              <ProfileField />
              <ProfileField value="w-48" />
              <ProfileField pill />
            </div>
            <div className="space-y-4">
              <Skeleton className="h-5 w-48" />
              <ProfileField pill />
              <ProfileField />
              <ProfileField value="w-28" />
            </div>
          </CardContent>
        </Card>
      </div>
    </LoadingRegion>
  );
}
