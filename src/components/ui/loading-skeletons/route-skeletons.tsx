import { KeyRound, Mail } from 'lucide-react';
import { DAO_PAGE_FRAME, NEW_DAO_PAGE_FRAME, PAGE_STACK } from '@/lib/page-frames';
import { AUTH_TITLES } from '@/lib/auth-copy';
import { cn } from '@/lib/utils';
import { BOARD_ROLES } from '@/lib/alerts';
import type { UserRole } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from './loading-region';
import { CardTitleSkeleton, PageHeaderSkeleton, TableSkeleton } from './building-blocks';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertsPageSkeleton,
  AuditJournalPageSkeleton,
  AuthCardSkeleton,
  ConsultationPageSkeleton,
  ConsultationReviewPageSkeleton,
  DaoDetailSkeleton,
  DaosPageSkeleton,
  DashboardPageSkeleton,
  FormCardSkeleton,
  FormPageSkeleton,
  OrganisationPageSkeleton,
  WorkCalendarPageSkeleton,
  BottlenecksPageSkeleton,
  OverviewPageSkeleton,
  ProfilePageSkeleton,
  ProjectCadreDetailSkeleton,
  ProjectsCadresPageSkeleton,
  ReportsOverviewSkeleton,
  ReportsPageSkeleton,
  SplashSkeleton,
  UsersPageSkeleton,
  StageBoardPageSkeleton,
  daoPanelFor,
  type DaoPanel,
} from './page-skeletons';

// The skeleton of each route, in one module that both the server (each route's loading.tsx) and the client (withAuth,
// the session restore) import, so a page looks the same however it is reached and the two can't drift apart.

// Routes whose layout gives only the header: the skeleton sits in the page's own frame

export function NewDaoRouteSkeleton() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <main className={NEW_DAO_PAGE_FRAME}>
        <FormPageSkeleton label="Chargement du formulaire de création" fields={10} />
      </main>
    </div>
  );
}

/** Without the user (route loading, session check) the Action panel, which most roles open on */
export function DaoRouteSkeleton({ panel }: { panel?: DaoPanel }) {
  return (
    <main className={DAO_PAGE_FRAME}>
      <DaoDetailSkeleton panel={panel} />
    </main>
  );
}

/** /dao/[id]/parcours: header, the holders card (totals + swimlane), the table of stays */
export function JourneyPageSkeleton() {
  return (
    <main className={DAO_PAGE_FRAME}>
      <LoadingRegion label="Chargement du parcours" className={PAGE_STACK}>
        <PageHeaderSkeleton />
        <Card>
          <CardTitleSkeleton title="w-80" />
          <CardContent className="space-y-6">
            {[0, 1, 2].map(i => (
              <Skeleton key={i} className="h-3 w-full max-w-xl" />
            ))}
            <Skeleton className="h-56 w-full rounded-md" />
          </CardContent>
        </Card>
        <Card>
          <CardTitleSkeleton title="w-40" />
          <CardContent>
            <TableSkeleton columns={7} rows={6} />
          </CardContent>
        </Card>
      </LoadingRegion>
    </main>
  );
}

export function UserFormRouteSkeleton() {
  return <FormPageSkeleton label="Chargement du formulaire utilisateur" fields={8} />;
}

// Full-screen pages

export function LoginRouteSkeleton() {
  return (
    <AuthCardSkeleton
      label="Chargement de la connexion"
      title={AUTH_TITLES.login.title}
      description={AUTH_TITLES.login.description}
      fields={2}
      footer={2}
    />
  );
}

export function ForgotPasswordRouteSkeleton() {
  return (
    <AuthCardSkeleton
      label="Chargement de la page"
      icon={Mail}
      title={AUTH_TITLES.forgot.title}
      description={AUTH_TITLES.forgot.description}
      fields={1}
      footer={1}
    />
  );
}

export function ResetPasswordRouteSkeleton() {
  return (
    <AuthCardSkeleton
      label="Chargement de la page"
      icon={KeyRound}
      title={AUTH_TITLES.reset.title}
      description={AUTH_TITLES.reset.description}
      fields={2}
      rules
      footer={1}
    />
  );
}

export function ChangePasswordRouteSkeleton() {
  return (
    <AuthCardSkeleton
      label="Chargement de la page"
      icon={KeyRound}
      title={AUTH_TITLES.change.title}
      description={AUTH_TITLES.change.description}
      fields={3}
      rules
      footer={1}
    />
  );
}

/** In the app frame like the page itself: header with the way back, then the form card (not a sign-in card) */
export function AdminResetPasswordRouteSkeleton() {
  return (
    <LoadingRegion label="Chargement de la réinitialisation" className={PAGE_STACK}>
      <PageHeaderSkeleton back />
      <FormCardSkeleton fields={3} columns={3} />
    </LoadingRegion>
  );
}

/**
 * Where a route's skeleton sits:
 * - `main`: the segment layout gives the header and the padded <main>; the skeleton is the content
 * - `page`: the layout gives only the header; the skeleton comes inside the page's own <main>
 * - `standalone`: no app frame at all (sign-in, password and redirect pages)
 */
export type RouteFrame = 'main' | 'page' | 'standalone';

/** What the address and the last session say about the page: its parts depend on both */
export interface RouteView {
  role?: UserRole;
  /** ?vue=etapes */
  board?: boolean;
}

export interface RouteSkeletonEntry {
  match: RegExp;
  frame: RouteFrame;
  render: (view?: RouteView) => React.ReactNode;
  /**
   * What the route's segment layout draws around the page inside <main> (the reports' sub-navigation, the profile's
   * width), for the session restore, which draws the frame itself before any layout has mounted. withAuth and
   * loading.tsx render inside the real layout and don't need it.
   */
  layout?: (page: React.ReactNode) => React.ReactNode;
}

/** The reports' sub-navigation (ReportsNav): rounded links, the current one filled */
function ReportsNavSkeleton() {
  return (
    <div className="-mx-3 flex gap-1">
      {['w-28', 'w-32'].map((width, i) => (
        <div key={width} className={cn('flex min-h-10 items-center rounded-md px-3', i === 0 && 'bg-muted')}>
          <Skeleton className={cn('h-4 rounded-full', width)} />
        </div>
      ))}
    </div>
  );
}

const reportsLayout = (page: React.ReactNode) => (
  <>
    <ReportsNavSkeleton />
    {page}
  </>
);

// The single map of route → loading skeleton, used by withAuth and the session restore (each loading.tsx renders
// the same component directly). First match wins, so a child route comes before its parent.
export const ROUTE_SKELETONS: RouteSkeletonEntry[] = [
  { match: /^\/dashboard\/?$/, frame: 'main', render: view => <DashboardPageSkeleton role={view?.role} /> },
  {
    match: /^\/daos\/?$/,
    frame: 'main',
    render: view =>
      view?.board && view.role && BOARD_ROLES.includes(view.role) ? (
        <StageBoardPageSkeleton />
      ) : (
        <DaosPageSkeleton st={view?.role === 'ST'} canCreate={view?.role === 'ST'} />
      ),
  },
  { match: /^\/dao\/new\/?$/, frame: 'page', render: () => <NewDaoRouteSkeleton /> },
  { match: /^\/dao\/[^/]+\/parcours\/?$/, frame: 'page', render: () => <JourneyPageSkeleton /> },
  {
    match: /^\/dao\/[^/]+\/?$/,
    frame: 'page',
    render: view => <DaoRouteSkeleton panel={view?.role && daoPanelFor(view.role)} />,
  },
  { match: /^\/projects-cadres\/[^/]+\/?$/, frame: 'main', render: () => <ProjectCadreDetailSkeleton /> },
  { match: /^\/projects-cadres\/?$/, frame: 'main', render: () => <ProjectsCadresPageSkeleton /> },
  { match: /^\/users\/manage\/?$/, frame: 'main', render: () => <UserFormRouteSkeleton /> },
  { match: /^\/users\/reset-password\/?$/, frame: 'main', render: () => <AdminResetPasswordRouteSkeleton /> },
  { match: /^\/users\/?$/, frame: 'main', render: () => <UsersPageSkeleton /> },
  { match: /^\/reports\/?$/, frame: 'main', render: () => <ReportsOverviewSkeleton />, layout: reportsLayout },
  { match: /^\/reports\/delais\/?$/, frame: 'main', render: () => <ReportsPageSkeleton />, layout: reportsLayout },
  { match: /^\/reports\/goulets\/?$/, frame: 'main', render: () => <BottlenecksPageSkeleton />, layout: reportsLayout },
  { match: /^\/overview\/?$/, frame: 'main', render: () => <OverviewPageSkeleton /> },
  {
    match: /^\/profile\/?$/,
    frame: 'main',
    render: () => <ProfilePageSkeleton />,
  },
  { match: /^\/alertes\/?$/, frame: 'main', render: () => <AlertsPageSkeleton /> },
  { match: /^\/admin\/journal\/?$/, frame: 'main', render: () => <AuditJournalPageSkeleton /> },
  { match: /^\/admin\/consultation\/?$/, frame: 'main', render: () => <ConsultationReviewPageSkeleton /> },
  { match: /^\/consultation\/?$/, frame: 'main', render: () => <ConsultationPageSkeleton /> },
  { match: /^\/admin\/organisation\/?$/, frame: 'main', render: () => <OrganisationPageSkeleton /> },
  { match: /^\/admin\/calendrier\/?$/, frame: 'main', render: () => <WorkCalendarPageSkeleton /> },
  { match: /^\/login\/?$/, frame: 'standalone', render: () => <LoginRouteSkeleton /> },
  { match: /^\/forgot-password\/?$/, frame: 'standalone', render: () => <ForgotPasswordRouteSkeleton /> },
  { match: /^\/reset-password\/?$/, frame: 'standalone', render: () => <ResetPasswordRouteSkeleton /> },
  { match: /^\/change-password\/?$/, frame: 'standalone', render: () => <ChangePasswordRouteSkeleton /> },
];

const FALLBACK: RouteSkeletonEntry = { match: /.*/, frame: 'standalone', render: () => <SplashSkeleton /> };

export function skeletonForPath(pathname: string | null): RouteSkeletonEntry {
  return ROUTE_SKELETONS.find(entry => entry.match.test(pathname ?? '')) ?? FALLBACK;
}
