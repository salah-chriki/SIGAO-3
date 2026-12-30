'use client';

import { usePathname } from 'next/navigation';
import { lastRole } from '@/lib/last-role';
import { skeletonForPath, type RouteView } from './route-skeletons';

/** Browser only: withAuth and the session restore draw nothing on the server */
export function currentRouteView(): RouteView {
  if (typeof window === 'undefined') return {};
  return { role: lastRole(), board: new URLSearchParams(window.location.search).get('vue') === 'etapes' };
}

/** The current route's skeleton, for loading states that can't import it directly (withAuth) */
export function RouteSkeleton() {
  return <>{skeletonForPath(usePathname()).render(currentRouteView())}</>;
}
