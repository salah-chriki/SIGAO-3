'use client';

import { useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { AlertItem } from '@/components/shared/alert-item';
import { useAuthStore } from '@/stores/auth-store';
import { useAlertStore } from '@/stores/alert-store';
import { hasAlertCentre, isBadgeAlert, SUPERVISION_ROLES } from '@/lib/alerts';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/types';

/** Same rhythm as the notifications bell: every 2 minutes while the tab is visible, and when it comes back. */
const ALERTS_REFRESH_MS = 2 * 60 * 1000;
const ALERTS_SHOWN = 6;

/**
 * The header's alert button: the number of alerts that need the user now (critical and warning ones they must act
 * on; for supervision, the critical ones), and the most urgent in a panel. The bell next to it keeps the events
 * ("X a validé…"); this one is the state of the dossiers, and empties itself as they move on.
 */
export function AlertsPopover() {
  const user = useAuthStore(state => state.user);
  const { alerts, loaded, error, refresh } = useAlertStore();
  const [open, setOpen] = useState(false);
  const enabled = hasAlertCentre(user?.role);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(onVisible, ALERTS_REFRESH_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [enabled, refresh]);

  const urgent = useMemo(() => alerts.filter(a => isBadgeAlert(a, user?.role)), [alerts, user?.role]);
  if (!user || !enabled) return null;

  const supervision = SUPERVISION_ROLES.includes(user.role as UserRole);
  const critical = urgent.some(a => a.severity === 'critical');
  const shown = alerts.slice(0, ALERTS_SHOWN);
  const count = urgent.length;

  return (
    <Popover
      open={open}
      onOpenChange={next => {
        setOpen(next);
        if (next) void refresh({ force: true });
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            count > 0 ? `Alertes, ${count} à traiter${critical ? ' dont des critiques' : ''}` : 'Alertes'
          }
        >
          <ShieldAlert className="size-5" aria-hidden="true" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-medium tabular-nums',
                critical ? 'bg-destructive text-destructive-foreground' : 'bg-warning text-warning-foreground'
              )}
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between gap-2 border-b p-4">
          <div>
            <h2 className="font-semibold">Alertes</h2>
            <p className="text-xs text-muted-foreground">
              {supervision ? 'Ce qui bloque ou retarde les dossiers' : 'Ce qui demande votre attention'}
            </p>
          </div>
          {alerts.length > 0 && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {alerts.length} au total
            </span>
          )}
        </div>
        {!loaded ? (
          <p className="p-6 text-center text-sm text-muted-foreground" role="status">
            Chargement des alertes…
          </p>
        ) : error && alerts.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground" role="status">
            Les alertes n’ont pas pu être chargées. Réessayez dans un instant.
          </p>
        ) : alerts.length === 0 ? (
          <div className="flex flex-col items-center gap-1 p-8 text-center" role="status">
            <ShieldCheck className="size-8 text-success" aria-hidden="true" />
            <p className="mt-2 font-medium">Aucune alerte</p>
            <p className="text-sm text-muted-foreground">Rien n’est en retard ni bloqué dans vos dossiers.</p>
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto">
            <div>
              {shown.map(alert => (
                <AlertItem
                  key={alert.id}
                  alert={alert}
                  compact
                  showActors={supervision}
                  onNavigate={() => setOpen(false)}
                />
              ))}
            </div>
          </div>
        )}
        <div className="border-t p-2">
          <Button asChild variant="ghost" className="w-full">
            <TransitionLink href="/alertes" onClick={() => setOpen(false)}>
              {alerts.length > ALERTS_SHOWN ? `Voir les ${alerts.length} alertes` : 'Ouvrir le centre d’alertes'}
            </TransitionLink>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
