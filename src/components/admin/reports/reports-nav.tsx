'use client';

import { createElement } from 'react';
import { usePathname } from 'next/navigation';
import { TransitionLink } from '@/components/shared/transition-link';
import { cn } from '@/lib/utils';
import { routeIcon } from '@/lib/route-icons';
import { useAuthStore } from '@/stores/auth-store';

// Each report and the roles that may open it (the pages' withAuth)
const REPORTS = [
  { href: '/reports', label: 'Vue d’ensemble', roles: ['Admin', 'Consultant'] },
  { href: '/reports/goulets', label: 'Délais et goulets', roles: ['Admin', 'Consultant', 'FunctionalAdmin'] },
  { href: '/reports/delais', label: 'Délais des jalons', roles: ['Admin', 'Consultant'] },
];

/** The reports' sub-navigation, above each report's own header: the reports this role may open. */
export function ReportsNav() {
  const pathname = usePathname()?.replace(/\/$/, '') || '/reports';
  const role = useAuthStore(state => state.user?.role);
  const reports = REPORTS.filter(r => !role || r.roles.includes(role));
  if (reports.length < 2) return null;
  return (
    <nav aria-label="Rapports" className="no-print">
      {/* pulled left by the links' padding: the first label starts under the page title's first letter */}
      <ul className="-mx-3 flex gap-1 overflow-x-auto">
        {reports.map(r => {
          const current = pathname === r.href;
          return (
            <li key={r.href}>
              <TransitionLink
                href={r.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  current ? 'bg-muted' : 'hover:bg-muted-subtle'
                )}
              >
                {createElement(routeIcon(r.href) ?? 'span', {
                  className: cn('size-4 shrink-0', current ? 'text-primary-text' : 'text-muted-foreground'),
                  'aria-hidden': true,
                })}
                {r.label}
              </TransitionLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
