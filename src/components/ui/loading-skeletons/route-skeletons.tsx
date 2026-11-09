import { KeyRound, Lock, Mail } from 'lucide-react';
import { DAO_PAGE_FRAME, NEW_DAO_PAGE_FRAME } from '@/lib/page-frames';
import {
  AuthCardSkeleton,
  DaoDetailSkeleton,
  DaosPageSkeleton,
  DashboardPageSkeleton,
  FormPageSkeleton,
  OverviewPageSkeleton,
  ProfilePageSkeleton,
  ProjectCadreDetailSkeleton,
  ProjectsCadresPageSkeleton,
  ReportsOverviewSkeleton,
  ReportsPageSkeleton,
  SplashSkeleton,
  UsersPageSkeleton,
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

export function DaoRouteSkeleton() {
  return (
    <main className={DAO_PAGE_FRAME}>
      <DaoDetailSkeleton />
    </main>
  );
}

export function UserFormRouteSkeleton() {
  return <FormPageSkeleton label="Chargement du formulaire utilisateur" fields={8} />;
}

// Full-screen pages

export function LoginRouteSkeleton() {
  return <AuthCardSkeleton label="Chargement de la connexion" fields={2} footer />;
}

export function ForgotPasswordRouteSkeleton() {
  return <AuthCardSkeleton label="Chargement de la page" icon={Mail} fields={1} />;
}

export function ResetPasswordRouteSkeleton() {
  return <AuthCardSkeleton label="Chargement de la page" icon={Lock} fields={2} />;
}

export function ChangePasswordRouteSkeleton() {
  return <AuthCardSkeleton label="Chargement de la page" icon={Lock} fields={3} />;
}

export function AdminResetPasswordRouteSkeleton() {
  return <AuthCardSkeleton label="Chargement de la réinitialisation" icon={KeyRound} fields={2} trailingButton />;
}

/**
 * Where a route's skeleton sits:
 * - `main`: the segment layout gives the header and the padded <main>; the skeleton is the content
 * - `page`: the layout gives only the header; the skeleton comes inside the page's own <main>
 * - `standalone`: no app frame at all (sign-in, password and redirect pages)
 */
export type RouteFrame = 'main' | 'page' | 'standalone';

export interface RouteSkeletonEntry {
  match: RegExp;
  frame: RouteFrame;
  render: () => React.ReactNode;
}

// The single map of route → loading skeleton, used by withAuth and the session restore (each loading.tsx renders
// the same component directly). First match wins, so a child route comes before its parent.
export const ROUTE_SKELETONS: RouteSkeletonEntry[] = [
  { match: /^\/dashboard\/?$/, frame: 'main', render: () => <DashboardPageSkeleton /> },
  { match: /^\/daos\/?$/, frame: 'main', render: () => <DaosPageSkeleton /> },
  { match: /^\/dao\/new\/?$/, frame: 'page', render: () => <NewDaoRouteSkeleton /> },
  { match: /^\/dao\/[^/]+\/?$/, frame: 'page', render: () => <DaoRouteSkeleton /> },
  { match: /^\/projects-cadres\/[^/]+\/?$/, frame: 'main', render: () => <ProjectCadreDetailSkeleton /> },
  { match: /^\/projects-cadres\/?$/, frame: 'main', render: () => <ProjectsCadresPageSkeleton /> },
  { match: /^\/users\/manage\/?$/, frame: 'main', render: () => <UserFormRouteSkeleton /> },
  { match: /^\/users\/reset-password\/?$/, frame: 'main', render: () => <AdminResetPasswordRouteSkeleton /> },
  { match: /^\/users\/?$/, frame: 'main', render: () => <UsersPageSkeleton /> },
  { match: /^\/reports\/?$/, frame: 'main', render: () => <ReportsOverviewSkeleton /> },
  { match: /^\/reports\/delais\/?$/, frame: 'main', render: () => <ReportsPageSkeleton /> },
  { match: /^\/overview\/?$/, frame: 'main', render: () => <OverviewPageSkeleton /> },
  { match: /^\/profile\/?$/, frame: 'main', render: () => <ProfilePageSkeleton /> },
  { match: /^\/login\/?$/, frame: 'standalone', render: () => <LoginRouteSkeleton /> },
  { match: /^\/forgot-password\/?$/, frame: 'standalone', render: () => <ForgotPasswordRouteSkeleton /> },
  { match: /^\/reset-password\/?$/, frame: 'standalone', render: () => <ResetPasswordRouteSkeleton /> },
  { match: /^\/change-password\/?$/, frame: 'standalone', render: () => <ChangePasswordRouteSkeleton /> },
];

const FALLBACK: RouteSkeletonEntry = { match: /.*/, frame: 'standalone', render: () => <SplashSkeleton /> };

export function skeletonForPath(pathname: string | null): RouteSkeletonEntry {
  return ROUTE_SKELETONS.find(entry => entry.match.test(pathname ?? '')) ?? FALLBACK;
}
