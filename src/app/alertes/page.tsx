'use client';

import { Suspense, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  CalendarClock,
  CalendarX2,
  CircleSlash,
  FileWarning,
  Hourglass,
  RefreshCw,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { IconTile, type IconTileTone } from '@/components/ui/icon-tile';
import { LoadingGate } from '@/components/ui/loading-gate';
import { withAuth } from '@/hooks/withAuth';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { useAuthStore } from '@/stores/auth-store';
import { useAlertStore, useFullAlertList } from '@/stores/alert-store';
import { useDirectionStore } from '@/stores/direction-store';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { LoadError } from '@/components/shared/load-error';
import { AlertItem, SEVERITY_STYLES } from '@/components/shared/alert-item';
import { AlertsListSkeleton, AlertsPageSkeleton } from '@/components/ui/loading-skeletons';
import { matchesSearch, searchWords } from '@/lib/search-text';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { cn } from '@/lib/utils';
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SEVERITY_LABELS,
  SEVERITY_ORDER,
  SUPERVISION_ROLES,
  countBy,
  visibleAlerts,
  type Alert,
  type AlertCategory,
} from '@/lib/alerts';
import type { UserRole } from '@/lib/types';
import { ALERT_TILE, ALERT_TILES, PAGE_STACK } from '@/lib/page-frames';

const FILTER_PARAMS = {
  search: 'q',
  severity: 'gravite',
  category: 'type',
  role: 'role',
  direction: 'direction',
} as const;
const TEXT_FILTERS = ['search'] as const;
const ROLE_ORDER: UserRole[] = ['ST', 'SM', 'CE', 'SB', 'Admin', 'FunctionalAdmin'];
/**
 * Alerts drawn per severity group before "Afficher les N suivantes". Supervision can have thousands (5,188 for Admin on
 * 5,000 dossiers): drawing them all took 3.5 s and 96,000 DOM nodes, and every keystroke in the search redrew them
 * (SIGAO-API perf/round-4). The counts above each group stay the full ones.
 */
const ALERT_PAGE = 50;

const CATEGORY_TILES: Record<AlertCategory, { icon: LucideIcon; tone: IconTileTone }> = {
  overdue: { icon: CalendarX2, tone: 'destructive' },
  workflow: { icon: CircleSlash, tone: 'destructive' },
  deadline: { icon: CalendarClock, tone: 'primary' },
  action: { icon: Hourglass, tone: 'warning' },
  document: { icon: FileWarning, tone: 'neutral' },
};

/** The five kinds of alert as filter buttons, each with its count: the page's summary. */
function CategoryTiles({
  counts,
  active,
  onSelect,
}: {
  counts: Partial<Record<AlertCategory, number>>;
  active: string;
  onSelect: (category: string) => void;
}) {
  return (
    <ul className={ALERT_TILES} aria-label="Alertes par type">
      {CATEGORY_ORDER.map(category => {
        const count = counts[category] ?? 0;
        const selected = active === category;
        return (
          <li key={category} className={ALERT_TILE}>
            <button
              type="button"
              aria-pressed={selected}
              disabled={count === 0 && !selected}
              onClick={() => onSelect(selected ? ANY : category)}
              className={cn(
                'flex h-full w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60 disabled:hover:bg-card',
                selected && 'border-primary bg-primary-subtle hover:bg-primary-subtle'
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-xl font-semibold tabular-nums">{count}</span>
                  <span className="text-sm font-medium">{CATEGORY_LABELS[category]}</span>
                </span>
                <span className="block text-xs text-muted-foreground">{CATEGORY_DESCRIPTIONS[category]}</span>
              </span>
              <IconTile {...CATEGORY_TILES[category]} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function AlertsPage() {
  const user = useAuthStore(state => state.user);
  const { alerts: received, loaded: anyLoaded, complete, error, loading, generatedAt, refresh } = useAlertStore();
  // the header's short list (the most urgent only) is not this page's: wait for the whole one
  const loaded = anyLoaded && (complete || error);
  // the list the header's badge and the dashboard count too (lib/alerts visibleAlerts)
  const alerts = useMemo(() => visibleAlerts(received), [received]);
  const { directions } = useDirectionStore();
  const supervision = SUPERVISION_ROLES.includes(user?.role as UserRole);
  const { values, applied, setFilter, reset, activeCount, isFiltered } = useUrlFilters({
    params: FILTER_PARAMS,
    text: TEXT_FILTERS,
    local: true,
  });

  // the whole list while this page is open; the header and the dashboard read only the most urgent ones
  useFullAlertList();

  const directionNames = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation || d.name])), [directions]);
  const roleOptions = useMemo(() => {
    const present = new Set(alerts.flatMap(a => a.actorRoles));
    return ROLE_ORDER.filter(r => present.has(r));
  }, [alerts]);
  const directionOptions = useMemo(
    () =>
      [...new Set(alerts.map(a => a.directionId).filter(Boolean))]
        .map(id => ({ id, label: directionNames.get(id) ?? 'Direction inconnue' }))
        .sort((a, b) => a.label.localeCompare(b.label, 'fr')),
    [alerts, directionNames]
  );

  // Every filter but the category, so the tiles count what the other filters leave
  const narrowed = useMemo(() => {
    const words = searchWords(applied.search);
    return alerts.filter(
      a =>
        (applied.severity === ANY || a.severity === applied.severity) &&
        (applied.role === ANY || a.actorRoles.includes(applied.role as UserRole)) &&
        (applied.direction === ANY || a.directionId === applied.direction) &&
        matchesSearch(words, [a.reference, a.title, a.message, a.detail, ...a.actorRoles.map(r => getRoleFullName(r))])
    );
  }, [alerts, applied]);
  const visible = useMemo(
    () => narrowed.filter(a => applied.category === ANY || a.category === applied.category),
    [narrowed, applied.category]
  );
  const categoryCounts = useMemo(() => countBy(narrowed, a => a.category), [narrowed]);
  const bySeverity = useMemo(
    () => SEVERITY_ORDER.map(severity => ({ severity, items: visible.filter(a => a.severity === severity) })),
    [visible]
  );

  if (!user) return null;

  const description = supervision
    ? 'Ce qui retarde ou bloque les dossiers, dans tous les services : jalons dépassés, dossiers sans acteur, attentes longues, pièces manquantes.'
    : 'Ce qui est en retard, attend depuis trop longtemps ou arrive à échéance dans vos dossiers. Vos tâches courantes sont dans la liste du tableau de bord. Une alerte disparaît d’elle-même quand le dossier avance.';

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Alertes"
        description={description}
        actions={
          <div className="flex items-center gap-3">
            {generatedAt && (
              <span className="text-xs text-muted-foreground">
                Mis à jour à {format(parseISO(generatedAt.endsWith('Z') ? generatedAt : `${generatedAt}Z`), 'HH:mm')}
              </span>
            )}
            <Button variant="outline" size="sm" onClick={() => void refresh({ force: true })} disabled={loading}>
              <RefreshCw className={cn(loading && 'animate-spin')} aria-hidden="true" />
              Actualiser
            </Button>
          </div>
        }
      />

      {!loaded ? (
        <AlertsListSkeleton supervision={supervision} />
      ) : error && alerts.length === 0 ? (
        <LoadError title="Les alertes n’ont pas pu être chargées" onRetry={() => void refresh({ force: true })} />
      ) : alerts.length === 0 ? (
        <NoResults
          filtered={false}
          onReset={reset}
          icon={ShieldCheck}
          emptyTitle="Aucune alerte"
          emptyDescription="Rien n’est en retard, bloqué ou incomplet dans vos dossiers. Les alertes apparaissent ici dès qu’un dossier en a besoin."
          noMatchDescription=""
        />
      ) : (
        <>
          <CategoryTiles
            counts={categoryCounts}
            active={applied.category}
            onSelect={value => setFilter('category', value)}
          />

          <div>
            <FilterBar
              label="Filtrer les alertes"
              activeCount={activeCount}
              onReset={reset}
              collapseOnPhone
              count={<ResultCount total={visible.length} />}
              className={supervision ? undefined : 'xl:grid-cols-3'}
            >
              <div className="grid gap-2">
                <Label htmlFor="alert-search">Recherche</Label>
                <Input
                  id="alert-search"
                  type="search"
                  placeholder="Référence, titre, alerte…"
                  value={values.search}
                  onChange={e => setFilter('search', e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="alert-severity">Gravité</Label>
                <Select value={values.severity} onValueChange={value => setFilter('severity', value)}>
                  <SelectTrigger id="alert-severity">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Toutes</SelectItem>
                    {SEVERITY_ORDER.map(severity => (
                      <SelectItem key={severity} value={severity}>
                        {SEVERITY_LABELS[severity]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="alert-category">Type</Label>
                <Select value={values.category} onValueChange={value => setFilter('category', value)}>
                  <SelectTrigger id="alert-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Tous les types</SelectItem>
                    {CATEGORY_ORDER.map(category => (
                      <SelectItem key={category} value={category}>
                        {CATEGORY_LABELS[category]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {supervision && (roleOptions.length > 1 || values.role !== ANY) && (
                <div className="grid gap-2">
                  <Label htmlFor="alert-role">À faire par</Label>
                  <Select value={values.role} onValueChange={value => setFilter('role', value)}>
                    <SelectTrigger id="alert-role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Tous les rôles</SelectItem>
                      {(values.role === ANY || roleOptions.includes(values.role as UserRole)
                        ? roleOptions
                        : [...roleOptions, values.role as UserRole]
                      ).map(role => (
                        <SelectItem key={role} value={role}>
                          {getRoleLabel(role)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {supervision && (directionOptions.length > 1 || values.direction !== ANY) && (
                <div className="grid gap-2">
                  <Label htmlFor="alert-direction">Direction</Label>
                  <Select value={values.direction} onValueChange={value => setFilter('direction', value)}>
                    <SelectTrigger id="alert-direction">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Toutes les directions</SelectItem>
                      {(values.direction === ANY || directionOptions.some(d => d.id === values.direction)
                        ? directionOptions
                        : [
                            ...directionOptions,
                            {
                              id: values.direction,
                              label: directionNames.get(values.direction) ?? 'Direction inconnue',
                            },
                          ]
                      ).map(d => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </FilterBar>

            {visible.length === 0 ? (
              <NoResults
                filtered={isFiltered}
                onReset={reset}
                emptyTitle="Aucune alerte"
                noMatchDescription="Aucune alerte ne correspond à ces filtres."
              />
            ) : (
              <div className="space-y-6">
                {bySeverity
                  .filter(group => group.items.length > 0)
                  .map(group => (
                    <AlertGroup
                      // a new filter starts each group again from its first alerts
                      key={`${group.severity}|${JSON.stringify(applied)}`}
                      severity={group.severity}
                      items={group.items}
                      supervision={supervision}
                    />
                  ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AlertGroup({
  severity,
  items,
  supervision,
}: {
  severity: Alert['severity'];
  items: Alert[];
  supervision: boolean;
}) {
  const Icon = SEVERITY_STYLES[severity].icon;
  const headingId = `alertes-${severity}`;
  const [shown, setShown] = useState(ALERT_PAGE);
  const remaining = items.length - shown;
  const next = Math.min(ALERT_PAGE, remaining);
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold">
        <Icon className={cn('size-5', SEVERITY_STYLES[severity].iconClass)} aria-hidden="true" />
        {SEVERITY_LABELS[severity]}
        <span className="text-sm font-normal tabular-nums text-muted-foreground">{items.length}</span>
      </h2>
      <ul className="space-y-2">
        {items.slice(0, shown).map(alert => (
          <li key={alert.id}>
            <AlertItem alert={alert} showActors={supervision || !alert.forMe} />
          </li>
        ))}
      </ul>
      {remaining > 0 && (
        <Button type="button" variant="outline" size="sm" onClick={() => setShown(n => n + ALERT_PAGE)}>
          {next === 1 ? 'Afficher la dernière alerte' : `Afficher les ${next} suivantes`}
          <span className="text-muted-foreground">
            ({remaining} restante{remaining > 1 ? 's' : ''})
          </span>
        </Button>
      )}
    </section>
  );
}

const AuthedAlertsPage = withAuth(AlertsPage, ['Admin', 'Consultant', 'FunctionalAdmin', 'ST', 'SM', 'CE', 'SB']);

// useSearchParams (the filters live in the URL) needs a Suspense boundary
export default function AlertsRoute() {
  return (
    <Suspense fallback={<AlertsPageSkeleton />}>
      <LoadingGate skeleton={<AlertsPageSkeleton />}>
        <AuthedAlertsPage />
      </LoadingGate>
    </Suspense>
  );
}
