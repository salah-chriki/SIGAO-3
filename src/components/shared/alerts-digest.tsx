'use client';

import { useEffect, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { AlertItem } from '@/components/shared/alert-item';
import { AlertsDigestSkeleton } from '@/components/ui/loading-skeletons';
import { useAlertStore } from '@/stores/alert-store';
import { SUPERVISION_ROLES, visibleAlerts } from '@/lib/alerts';
import type { User, UserRole } from '@/lib/types';

const DIGEST_SIZE = 4;

/**
 * The dashboard's "Alertes prioritaires": the most urgent of the alerts the header's badge and /alertes count (the
 * same list and the same number), i.e. what is late, blocked, due soon or out of the workflow. Routine turns are not
 * alerts: the task inbox below lists them. Nothing is shown when there is none: the dashboard goes straight to the
 * inbox.
 */
export function AlertsDigest({ user }: { user: User }) {
  const { alerts, loaded, refresh } = useAlertStore();
  const supervision = SUPERVISION_ROLES.includes(user.role as UserRole);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const priority = useMemo(() => visibleAlerts(alerts), [alerts]);

  // While loading, the section's shape: the inbox under it used to jump down when the alerts arrived
  if (!loaded) return <AlertsDigestSkeleton />;
  if (priority.length === 0) return null;

  const headingId = 'alertes-prioritaires';
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={headingId} className="text-lg font-semibold">
            Alertes prioritaires
            <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
              {priority.length > DIGEST_SIZE
                ? `(les ${DIGEST_SIZE} plus urgentes sur ${priority.length})`
                : `(${priority.length})`}
            </span>
          </h2>
          <p className="text-sm text-muted-foreground">
            {supervision
              ? 'Dossiers en retard, bloqués ou incomplets, dans tous les services.'
              : 'Dossiers en retard, bloqués ou incomplets qui dépendent de vous.'}
          </p>
        </div>
        <Button asChild variant="link" className="h-auto px-0">
          <TransitionLink href="/alertes">
            {priority.length > DIGEST_SIZE ? `Voir les ${priority.length} alertes` : 'Toutes les alertes'}
            <ArrowRight aria-hidden="true" />
          </TransitionLink>
        </Button>
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {priority.slice(0, DIGEST_SIZE).map(alert => (
          <li key={alert.id}>
            <AlertItem alert={alert} showActors={supervision} />
          </li>
        ))}
      </ul>
    </section>
  );
}
