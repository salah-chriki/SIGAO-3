'use client';

import { useEffect, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { AlertItem } from '@/components/shared/alert-item';
import { AlertsDigestSkeleton } from '@/components/ui/loading-skeletons';
import { useAlertStore } from '@/stores/alert-store';
import { SUPERVISION_ROLES, visibleAlerts } from '@/lib/alerts';
import { ALERT_STRIP, ALERT_STRIP_ITEM } from '@/lib/page-frames';
import type { User, UserRole } from '@/lib/types';

const DIGEST_SIZE = 4;

/**
 * The dashboard's "Alertes prioritaires": the most urgent of the alerts the header's badge and /alertes count (the
 * same list and the same number), i.e. what is late, blocked, due soon or out of the workflow. Routine turns are not
 * alerts: the task inbox below lists them. Nothing is shown when there is none: the dashboard goes straight to the
 * inbox.
 */
export function AlertsDigest({ user }: { user: User }) {
  const { alerts, total, loaded, refresh } = useAlertStore();
  const supervision = SUPERVISION_ROLES.includes(user.role as UserRole);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const priority = useMemo(() => visibleAlerts(alerts), [alerts]);

  // While loading, the section's shape: the inbox under it used to jump down when the alerts arrived
  if (!loaded) return <AlertsDigestSkeleton />;
  if (total === 0 || priority.length === 0) return null;

  const headingId = 'alertes-prioritaires';
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="lg:flex lg:items-baseline lg:gap-3">
          <h2 id={headingId} className="text-lg font-semibold">
            Alertes prioritaires
            <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
              {total > DIGEST_SIZE ? `les ${DIGEST_SIZE} plus urgentes sur ${total}` : total}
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
            {total > DIGEST_SIZE ? `Voir les ${total} alertes` : 'Toutes les alertes'}
            <ArrowRight aria-hidden="true" />
          </TransitionLink>
        </Button>
      </div>
      {/* One row of cards, so the inbox under it (the page's main content) stays on the first screen; on a phone the
          row scrolls sideways instead of filling the screen */}
      <ul className={ALERT_STRIP}>
        {priority.slice(0, DIGEST_SIZE).map(alert => (
          <li key={alert.id} className={ALERT_STRIP_ITEM}>
            <AlertItem alert={alert} stacked showActors={supervision} />
          </li>
        ))}
      </ul>
    </section>
  );
}
