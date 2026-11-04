'use client';

import { usePathname } from 'next/navigation';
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
  ReportsPageSkeleton,
  SplashSkeleton,
  UsersPageSkeleton,
} from './page-skeletons';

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

// The single map of route → loading skeleton, used by every route's loading.tsx, withAuth and the session restore.
// First match wins, so a child route comes before its parent.
export const ROUTE_SKELETONS: RouteSkeletonEntry[] = [
  { match: /^\/dashboard\/?$/, frame: 'main', render: () => <DashboardPageSkeleton /> },
  { match: /^\/daos\/?$/, frame: 'main', render: () => <DaosPageSkeleton /> },
  {
    match: /^\/dao\/new\/?$/,
    frame: 'page',
    render: () => (
      <main className={NEW_DAO_PAGE_FRAME}>
        <FormPageSkeleton label="Chargement du formulaire de création" fields={10} />
      </main>
    ),
  },
  {
    match: /^\/dao\/[^/]+\/?$/,
    frame: 'page',
    render: () => (
      <main className={DAO_PAGE_FRAME}>
        <DaoDetailSkeleton />
      </main>
    ),
  },
  { match: /^\/projects-cadres\/[^/]+\/?$/, frame: 'main', render: () => <ProjectCadreDetailSkeleton /> },
  { match: /^\/projects-cadres\/?$/, frame: 'main', render: () => <ProjectsCadresPageSkeleton /> },
  {
    match: /^\/users\/manage\/?$/,
    frame: 'main',
    render: () => <FormPageSkeleton label="Chargement du formulaire utilisateur" fields={8} />,
  },
  {
    match: /^\/users\/reset-password\/?$/,
    frame: 'main',
    render: () => (
      <AuthCardSkeleton label="Chargement de la réinitialisation" icon={KeyRound} fields={2} trailingButton />
    ),
  },
  { match: /^\/users\/?$/, frame: 'main', render: () => <UsersPageSkeleton /> },
  { match: /^\/reports\/?$/, frame: 'main', render: () => <ReportsPageSkeleton /> },
  { match: /^\/overview\/?$/, frame: 'main', render: () => <OverviewPageSkeleton /> },
  { match: /^\/profile\/?$/, frame: 'main', render: () => <ProfilePageSkeleton /> },
  {
    match: /^\/login\/?$/,
    frame: 'standalone',
    render: () => <AuthCardSkeleton label="Chargement de la connexion" fields={2} footer />,
  },
  {
    match: /^\/forgot-password\/?$/,
    frame: 'standalone',
    render: () => <AuthCardSkeleton label="Chargement de la page" icon={Mail} fields={1} />,
  },
  {
    match: /^\/reset-password\/?$/,
    frame: 'standalone',
    render: () => <AuthCardSkeleton label="Chargement de la page" icon={Lock} fields={2} />,
  },
  {
    match: /^\/change-password\/?$/,
    frame: 'standalone',
    render: () => <AuthCardSkeleton label="Chargement de la page" icon={Lock} fields={3} />,
  },
];

const FALLBACK: RouteSkeletonEntry = { match: /.*/, frame: 'standalone', render: () => <SplashSkeleton /> };

export function skeletonForPath(pathname: string | null): RouteSkeletonEntry {
  return ROUTE_SKELETONS.find(entry => entry.match.test(pathname ?? '')) ?? FALLBACK;
}

/** The current route's skeleton, for loading states that can't import it directly (withAuth) */
export function RouteSkeleton() {
  return <>{skeletonForPath(usePathname()).render()}</>;
}
