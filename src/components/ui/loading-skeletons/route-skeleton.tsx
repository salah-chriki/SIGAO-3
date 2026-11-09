'use client';

import { usePathname } from 'next/navigation';
import { skeletonForPath } from './route-skeletons';

/** The current route's skeleton, for loading states that can't import it directly (withAuth) */
export function RouteSkeleton() {
  return <>{skeletonForPath(usePathname()).render()}</>;
}
