import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from './loading-region';
import {
  CardTitleSkeleton,
  FilterSkeleton,
  FormSkeleton,
  KpiGridSkeleton,
  PageHeaderSkeleton,
  TableSkeleton,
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
      <Card className="w-full max-w-md border-primary/20 shadow-xl">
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
            <Skeleton className="mx-auto h-4 w-64" />
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="space-y-6">
            {Array.from({ length: fields }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
        </CardContent>
        {footer && (
          <div className="space-y-2 border-t p-6 pt-4">
            <Skeleton className="mx-auto h-4 w-32" />
            <Skeleton className="mx-auto h-4 w-64" />
          </div>
        )}
      </Card>
      {trailingButton && <Skeleton className="mt-4 h-10 w-72" />}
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
      <Card className="w-full max-w-md border-primary/20 shadow-xl">
        <CardContent className="flex flex-col items-center space-y-6 p-8">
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
// App pages (inside the header + <main> layout)
// ---------------------------------------------------------------------------------------------------------------

/** Role home: a heading, then sections of stat or task cards */
export function DashboardPageSkeleton({ sections = 2 }: { sections?: number }) {
  return (
    <LoadingRegion label="Chargement du tableau de bord" className="space-y-6">
      <PageHeaderSkeleton />
      {Array.from({ length: sections }).map((_, i) => (
        <Card key={i}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-8 w-24" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, j) => (
                <Card key={j}>
                  <CardContent className="space-y-3 p-6">
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-6 w-8 rounded-full" />
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <Skeleton className="mx-auto h-8 w-20" />
                    <Skeleton className="mx-auto h-4 w-32" />
                  </CardContent>
                </Card>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </LoadingRegion>
  );
}

/**
 * The task inbox on the role home, under the page's real header: card title and description, filter pills and the
 * search field, then the table (Dossier, Action, Étape, [En attente de, Direction,] En attente depuis).
 */
export function TaskInboxSkeleton({ supervision = false }: { supervision?: boolean }) {
  return (
    <LoadingRegion label="Chargement des dossiers en attente">
      <Card>
        <CardHeader className="space-y-3">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-80 max-w-full" />
            <Skeleton className="h-4 w-full max-w-lg" />
          </div>
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="flex flex-wrap gap-2">
              {['w-20', 'w-28', 'w-24'].map(width => (
                <Skeleton key={width} className={`h-9 ${width}`} />
              ))}
            </div>
            <div className="w-full space-y-1 md:w-72">
              <Skeleton className="h-4 w-20 rounded-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <TableSkeleton columns={supervision ? 6 : 4} rows={5} badgeColumns={[2]} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** A list page: card title, filter bar, table */
function ListPageSkeleton({
  label,
  filters,
  columns,
  badgeColumns,
  actions = 0,
  align,
  showExport = true,
}: {
  label: string;
  filters: number;
  columns: number;
  badgeColumns?: number[];
  actions?: number;
  align?: 'left' | 'center';
  showExport?: boolean;
}) {
  return (
    <LoadingRegion label={label}>
      <Card>
        <CardTitleSkeleton actions={actions} />
        <CardContent className="space-y-6">
          <FilterSkeleton filters={filters} showExport={showExport} />
          <TableSkeleton columns={columns} badgeColumns={badgeColumns} align={align} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

export function DaosPageSkeleton() {
  return <ListPageSkeleton label="Chargement des appels d'offres" filters={4} columns={10} badgeColumns={[5]} />;
}

export function ProjectsCadresPageSkeleton() {
  return (
    <ListPageSkeleton
      label="Chargement des projets"
      filters={3}
      columns={9}
      badgeColumns={[3, 7]}
      actions={1}
      align="center"
    />
  );
}

/** The projects table alone, while a new page of results loads under the filters */
export function ProjectsCadresTableSkeleton() {
  return (
    <LoadingRegion label="Chargement des projets">
      <TableSkeleton columns={9} rows={5} badgeColumns={[3, 7]} align="center" />
    </LoadingRegion>
  );
}

export function UsersPageSkeleton() {
  return (
    <ListPageSkeleton label="Chargement des utilisateurs" filters={3} columns={5} badgeColumns={[2]} actions={2} showExport={false} />
  );
}

export function OverviewPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du suivi des processus">
      <Card>
        <CardTitleSkeleton />
        <CardContent className="space-y-6">
          <FilterSkeleton filters={2} />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-lg border p-4">
              <Skeleton className="h-5 w-56" />
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, j) => (
                  <Skeleton key={j} className="h-16" />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

export function ReportsPageSkeleton() {
  return (
    <LoadingRegion label="Chargement du rapport" className="space-y-6">
      <PageHeaderSkeleton />
      <KpiGridSkeleton count={3} />
      <Card>
        <CardTitleSkeleton />
        <CardContent className="pt-6">
          <FilterSkeleton filters={2} showExport={false} />
          <TableSkeleton columns={7} badgeColumns={[6]} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** The body of a DAO under its header: the role's view (summary, documents, actions) */
export function DaoViewSkeleton() {
  return (
    <LoadingRegion label="Chargement du dossier" className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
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
          <CardHeader>
            <Skeleton className="h-6 w-40" />
          </CardHeader>
          <CardContent className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 rounded border p-3">
                <Skeleton className="h-8 w-8 rounded-full" />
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
        <CardHeader>
          <Skeleton className="h-6 w-36" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-full rounded-full" />
          <Skeleton className="h-4 w-4/5 rounded-full" />
          <Skeleton className="mt-2 h-10 w-full" />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

/** A whole DAO page: back button, title and reference, status strip, stage progress, then the role's view */
export function DaoDetailSkeleton() {
  return (
    <LoadingRegion label="Chargement du dossier" className="space-y-6 md:space-y-8">
      <div className="space-y-4">
        <div className="flex items-start gap-3 md:gap-4">
          <Skeleton className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-8 w-full max-w-2xl md:h-10" />
            <Skeleton className="h-6 w-40" />
          </div>
        </div>
        <Skeleton className="h-14 w-full" />
      </div>
      <Card>
        <CardContent className="p-4 md:p-6">
          <div className="flex items-center justify-between gap-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-2">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="hidden h-3 w-16 rounded-full md:block" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <DaoViewSkeleton />
    </LoadingRegion>
  );
}

/** A create / edit page: back button and heading, then the form in a card */
export function FormPageSkeleton({ label, fields = 8 }: { label: string; fields?: number }) {
  return (
    <LoadingRegion label={label} className="space-y-6">
      <PageHeaderSkeleton back />
      <Card>
        <CardContent className="p-6">
          <FormSkeleton fields={fields} columns={2} />
        </CardContent>
      </Card>
    </LoadingRegion>
  );
}

export function ProjectCadreDetailSkeleton() {
  return (
    <LoadingRegion label="Chargement du projet" className="space-y-6">
      <PageHeaderSkeleton back />
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-4 w-32 rounded-full" />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-56" />
        </CardHeader>
        <CardContent>
          <TableSkeleton columns={5} rows={4} badgeColumns={[3]} />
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
      className="container flex min-h-[calc(100vh-200px)] items-center justify-center py-8"
    >
      <div className="flex w-full max-w-7xl flex-col gap-6 md:flex-row">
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
            <Skeleton className="h-4 w-64" />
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
