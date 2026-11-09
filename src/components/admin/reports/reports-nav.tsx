'use client';

import { usePathname } from 'next/navigation';
import { TransitionLink } from '@/components/shared/transition-link';
import { cn } from '@/lib/utils';

const REPORTS = [
  { href: '/reports', label: 'Vue d’ensemble' },
  { href: '/reports/delais', label: 'Délais des jalons' },
];

/** The reports' sub-navigation, above each report's own header. */
export function ReportsNav() {
  const pathname = usePathname()?.replace(/\/$/, '') || '/reports';
  return (
    <nav aria-label="Rapports" className="no-print -mt-2 mb-4 border-b">
      <ul className="flex gap-1 overflow-x-auto">
        {REPORTS.map(r => {
          const current = pathname === r.href;
          return (
            <li key={r.href}>
              <TransitionLink
                href={r.href}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-10 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  current
                    ? 'border-primary text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {r.label}
              </TransitionLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
