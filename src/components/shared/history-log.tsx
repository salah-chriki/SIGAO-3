'use client';

import React, { useCallback, useId, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowDownUp, History, Package, Search, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import type { HistoryEvent, ProjectStage, Market, UserRole, Lot } from '@/lib/types';
import { STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { formatDateTime } from '@/lib/formatDateTime';
import { useAuthStore } from '@/stores/auth-store';
import { hasUserPermission } from '@/lib/user-permissions';
import { getRoleFullName } from '@/lib/role-labels';
import { matchesSearch, searchWords } from '@/lib/search-text';
import { marketLabel } from '@/lib/project-timeline';
import { actionLabel } from '@/lib/history-labels';
import { useJourney } from '@/components/shared/journey-context';
import { JourneySummaryCard } from '@/components/shared/journey-swimlane';

/** How many events are drawn before "Afficher plus" */
const PAGE = 30;

const ALL = 'all';

/**
 * URL parameter narrowing the list to one stage (?etape=VALIDATION_SM), set by the stage tracker of the DAO page so a
 * stage opens the actions recorded at it.
 */
export const HISTORY_STAGE_PARAM = 'etape';
const AO = 'ao';

/** The day of a record time (a UTC instant) or of an action date (a calendar day, no time zone) */
const dayKey = (value: Date | string, isUTC = true) => formatDateTime(value, 'yyyy-MM-dd', isUTC);

/** An entry made this many calendar days after the action is flagged: its stage's duration on screen was wrong until then */
const LATE_ENTRY_DAYS = 5;
/** Calendar days between the action's date and the day it was recorded */
function entryDelay(actionDate: Date | string, timestamp: Date | string): number {
  const day = (key: string) => new Date(`${key}T00:00:00`).getTime();
  return Math.round((day(dayKey(timestamp)) - day(dayKey(actionDate, false))) / 86_400_000);
}

/** The user's name as recorded, with the role spelled out only when the name does not already say it */
function who(event: HistoryEvent) {
  const name = event.userName || 'Utilisateur inconnu';
  if (!event.role || name.includes('(')) return name;
  return `${name} (${getRoleFullName(event.role as UserRole)})`;
}

/**
 * An action's comment without its lot number when the AO has a single lot: « Le marché du lot 1 a été attribué à X »
 * reads « Le marché a été attribué à X ». Applied on display, so entries recorded earlier read the same.
 */
export function withoutSingleLot(details: string, lots?: Pick<Lot, 'lotNumber'>[]): string {
  if (lots?.length !== 1) return details;
  const number = (lots[0].lotNumber ?? '').trim().replace(/^lot\s*/i, '') || '1';
  const n = `(?:n°\\s*)?${number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`;
  return details
    .replace(new RegExp(`\\s+du lot ${n}`, 'gi'), '')
    .replace(new RegExp(`^lot ${n}\\s*:\\s*`, 'gi'), '')
    .replace(new RegExp(`\\b(lot) ${n}`, 'gi'), '$1');
}

interface Scope {
  value: string;
  label: string;
  count: number;
}

/**
 * The dossier's audit trail as a timeline grouped by day: what was done, by whom, at which stage, and the comment
 * left with it. One list for the AO and its markets (a market's events carry its reference), narrowed with the scope
 * buttons and the search box; nothing scrolls inside the card.
 */
export const HistoryLog = React.memo(function HistoryLog({
  history,
  markets,
  lots,
}: {
  history: HistoryEvent[];
  markets?: Market[];
  /** The AO's lots: with a single one, the action comments drop its number */
  lots?: Lot[];
}) {
  const { user } = useAuthStore();
  const canAccessHistory = hasUserPermission(user, 'AccessAOHistory');
  const searchId = useId();

  const [scope, setScope] = useState<string>(ALL);
  const [query, setQuery] = useState('');
  const [actor, setActor] = useState(ALL);
  const [newestFirst, setNewestFirst] = useState(true);
  const [shown, setShown] = useState(PAGE);

  // The stage comes from the URL only, so a shared link or the tracker opens the same view
  const params = useSearchParams();
  const requested = params?.get(HISTORY_STAGE_PARAM);
  const stage = requested && STAGES.includes(requested as ProjectStage) ? (requested as ProjectStage) : null;
  const clearStage = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete(HISTORY_STAGE_PARAM);
    // `null`, not history.state: Next skips its useSearchParams sync when given its own internal state
    window.history.replaceState(null, '', url);
    setShown(PAGE);
  }, []);

  const marketNames = useMemo(() => {
    const names = new Map<string, string>();
    (markets ?? []).forEach((market, index) => market.id && names.set(market.id, marketLabel(market, index)));
    return names;
  }, [markets]);

  const scopes = useMemo<Scope[]>(() => {
    const marketIds = Array.from(new Set(history.filter(h => h.marketId).map(h => h.marketId!)));
    const list: Scope[] = [
      { value: ALL, label: 'Tout', count: history.length },
      { value: AO, label: 'Appel d’offres', count: history.filter(h => !h.marketId).length },
    ];
    marketIds.forEach((id, index) =>
      list.push({
        value: id,
        label: `Marché ${marketNames.get(id) ?? `n° ${index + 1}`}`,
        count: history.filter(h => h.marketId === id).length,
      })
    );
    return list;
  }, [history, marketNames]);

  const events = useMemo(() => {
    const words = searchWords(query);
    const filtered = history.filter(event => {
      if (stage && event.stage !== stage) return false;
      if (actor !== ALL && event.userId !== actor) return false;
      if (scope === AO && event.marketId) return false;
      if (scope !== ALL && scope !== AO && event.marketId !== scope) return false;
      return matchesSearch(words, [
        actionLabel(event.action),
        event.details && withoutSingleLot(event.details, lots),
        who(event),
        event.marketId ? marketNames.get(event.marketId) : undefined,
      ]);
    });
    return filtered.sort((a, b) => {
      const diff = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      return newestFirst ? -diff : diff;
    });
  }, [history, scope, query, newestFirst, marketNames, stage, actor, lots]);

  // Who acted in this dossier (shown when more than one person did)
  const actors = useMemo(() => {
    const byId = new Map<string, string>();
    for (const h of history) if (h.userId && !byId.has(h.userId)) byId.set(h.userId, who(h));
    return [...byId].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }, [history]);

  const days = useMemo(() => {
    const groups: { key: string; date: Date | string; events: HistoryEvent[] }[] = [];
    events.slice(0, shown).forEach(event => {
      const key = dayKey(event.timestamp);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.events.push(event);
      else groups.push({ key, date: event.timestamp, events: [event] });
    });
    return groups;
  }, [events, shown]);

  const journey = useJourney();
  const projectId = useParams()?.id as string | undefined;

  if (!canAccessHistory) {
    return null;
  }

  const filtering = query.trim() !== '' || scope !== ALL || actor !== ALL || !!stage;

  return (
    <div className="space-y-4">
      {/* the recorded stage moves first: where the time went, then every action */}
      {journey && projectId && <JourneySummaryCard journey={journey} projectId={projectId} />}
      <Card>
        <CardHeader>
          <CardTitle>Historique du dossier</CardTitle>
          <CardDescription>
            Chaque action enregistrée sur l’appel d’offres et ses marchés : qui l’a faite, à quelle étape, et le
            commentaire laissé.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {history.length === 0 ? (
            <EmptyState title="Aucune action enregistrée" icon={History} />
          ) : (
            <>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {scopes.length > 2 && (
                  <div role="group" aria-label="Afficher les actions de" className="flex flex-wrap gap-2">
                    {scopes.map(item => (
                      <Button
                        key={item.value}
                        type="button"
                        size="sm"
                        variant={scope === item.value ? 'default' : 'outline'}
                        aria-pressed={scope === item.value}
                        onClick={() => {
                          setScope(item.value);
                          setShown(PAGE);
                        }}
                      >
                        {item.value !== ALL && item.value !== AO && <Package aria-hidden="true" />}
                        {item.label}
                        <span className="font-normal tabular-nums">{item.count}</span>
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 lg:ml-auto">
                  {actors.length > 1 && (
                    <div className="w-full sm:w-56">
                      <Select
                        value={actor}
                        onValueChange={value => {
                          setActor(value);
                          setShown(PAGE);
                        }}
                      >
                        <SelectTrigger aria-label="Filtrer par personne">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ALL}>Toutes les personnes</SelectItem>
                          {actors.map(a => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="relative min-w-0 flex-1 lg:w-80 lg:flex-none">
                    <label htmlFor={searchId} className="sr-only">
                      Rechercher dans l’historique
                    </label>
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id={searchId}
                      type="search"
                      value={query}
                      onChange={e => {
                        setQuery(e.target.value);
                        setShown(PAGE);
                      }}
                      placeholder="Action, personne, commentaire…"
                      className="pl-9"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setNewestFirst(v => !v)}
                    aria-label={
                      newestFirst ? 'Trier du plus ancien au plus récent' : 'Trier du plus récent au plus ancien'
                    }
                    title={newestFirst ? 'Plus récents d’abord' : 'Plus anciens d’abord'}
                  >
                    <ArrowDownUp aria-hidden="true" />
                    <span className="hidden sm:inline">{newestFirst ? 'Plus récents' : 'Plus anciens'}</span>
                  </Button>
                </div>
              </div>

              {stage && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">Étape :</span>
                  <StageBadge stage={stage} />
                  <Button type="button" variant="ghost" size="sm" onClick={clearStage}>
                    <X aria-hidden="true" />
                    Toutes les étapes
                    <span className="sr-only"> (retirer le filtre « {STAGE_DISPLAY_NAMES[stage]} »)</span>
                  </Button>
                </div>
              )}

              <p className="text-sm text-muted-foreground" role="status">
                {events.length} action{events.length > 1 ? 's' : ''}
                {filtering && ` sur ${history.length}`}
              </p>

              {events.length === 0 ? (
                <EmptyState
                  title="Aucune action ne correspond"
                  description="Modifiez la recherche ou affichez toutes les actions."
                  icon={Search}
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setQuery('');
                        setScope(ALL);
                        setActor(ALL);
                        if (stage) clearStage();
                      }}
                    >
                      <X aria-hidden="true" />
                      Effacer les filtres
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-6">
                  {days.map(day => (
                    <section key={day.key} aria-label={formatDateTime(day.date, 'EEEE d MMMM yyyy')}>
                      <h3 className="sticky top-0 z-10 -mx-1 mb-2 bg-card px-1 py-1 text-sm font-semibold first-letter:uppercase">
                        {formatDateTime(day.date, 'EEEE d MMMM yyyy')}
                      </h3>
                      <ol className="relative space-y-0 border-l pl-6 ml-2">
                        {day.events.map((event, index) => {
                          const backdated =
                            event.actionDate && dayKey(event.actionDate, false) !== dayKey(event.timestamp);
                          const market = event.marketId ? marketNames.get(event.marketId) : undefined;
                          return (
                            <li key={event.id ?? `${day.key}-${index}`} className="relative pb-4 last:pb-0">
                              <span
                                className="absolute -left-8 top-1 h-4 w-4 rounded-full border-2 border-card bg-primary ring-1 ring-primary-border"
                                aria-hidden="true"
                              />
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <time
                                  dateTime={formatDateTime(event.timestamp, "yyyy-MM-dd'T'HH:mm")}
                                  className="text-sm tabular-nums text-muted-foreground"
                                >
                                  {formatDateTime(event.timestamp, 'HH:mm')}
                                </time>
                                <span className="font-medium">{actionLabel(event.action)}</span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                                <span>{who(event)}</span>
                                {event.stage && <StageBadge stage={event.stage as ProjectStage} className="text-xs" />}
                                {market && scope === ALL && (
                                  <StatusBadge tone="neutral" icon={Package} className="text-xs">
                                    {market}
                                  </StatusBadge>
                                )}
                              </div>
                              {backdated && (
                                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                                  <span>
                                    <span className="text-muted-foreground">Date de l’action : </span>
                                    {formatDateTime(event.actionDate!, 'd MMMM yyyy', false)}
                                  </span>
                                  {/* how late it was entered: a late entry freezes the dossier on screen until then */}
                                  {(() => {
                                    const late = entryDelay(event.actionDate!, event.timestamp);
                                    if (late <= 0) return null;
                                    const text = `saisie ${late} jour${late > 1 ? 's' : ''} après`;
                                    return late >= LATE_ENTRY_DAYS ? (
                                      <StatusBadge tone="warning" icon={null} className="text-xs">
                                        {text}
                                      </StatusBadge>
                                    ) : (
                                      <span className="text-xs text-muted-foreground">({text})</span>
                                    );
                                  })()}
                                </p>
                              )}
                              {event.details && (
                                <blockquote className="mt-2 max-w-prose whitespace-pre-line break-words rounded-md border-l-2 border-primary-border bg-muted-subtle px-3 py-2 text-sm">
                                  {withoutSingleLot(event.details, lots)}
                                </blockquote>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  ))}
                  {events.length > shown && (
                    <div className="flex justify-center">
                      <Button variant="outline" onClick={() => setShown(n => n + PAGE)}>
                        Afficher plus ({events.length - shown} restante{events.length - shown > 1 ? 's' : ''})
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
});
