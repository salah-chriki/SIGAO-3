'use client';

import type { HistoryEvent, UserRole } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useMemo } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TransitionLink } from '@/components/shared/transition-link';
import { ROW_LINK, ROW_LINK_TEXT, ROW_TARGET, RowChevron } from '@/components/shared/row-link';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/ui/empty-state';
import { HISTORY_ACTIONS, HISTORY_ACTION_DISPLAY_NAMES } from '@/lib/organization';
import { getRoleLabel } from '@/lib/role-labels';
import { ListX } from 'lucide-react';

interface RecentActivityProps {
  history: HistoryEvent[];
  /** Loads more events; omitted when there are no more to load */
  onShowMore?: () => void;
  loadingMore?: boolean;
  /** The direction filter is on: the feed shows that direction's dossiers only */
  filtered?: boolean;
}

/**
 * The action as a readable label. History actions are codes, sometimes followed by free text
 * ("DAO_SENT_TO_CE Référence: 02/2026"), read as history-log.tsx reads them.
 */
export function activityLabel(action: string) {
  const [first, ...rest] = action.split(' ');
  const label = HISTORY_ACTION_DISPLAY_NAMES[first as keyof typeof HISTORY_ACTIONS];
  if (!label) return action;
  return rest.length > 0 ? `${label} — ${rest.join(' ')}` : label;
}

export function RecentActivity({ history, onShowMore, loadingMore, filtered }: RecentActivityProps) {
  // A sorted copy: the array belongs to the caller
  const events = useMemo(
    () => [...history].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [history]
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activité récente</CardTitle>
        <CardDescription>
          {filtered
            ? 'Les dernières actions enregistrées sur les dossiers de cette direction.'
            : 'Les dernières actions enregistrées, tous dossiers confondus.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {events.length > 0 ? (
          <>
            <ol className="-mx-2 space-y-1">
              {events.map(event => (
                <li key={event.id} className={cn(ROW_TARGET, 'flex items-start gap-4 rounded-md p-2')}>
                  <Avatar className="h-9 w-9" aria-hidden="true">
                    <AvatarFallback>{event.userName?.charAt(0) || '?'}</AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 flex-1 gap-1 text-sm">
                    <p className="font-medium">{activityLabel(event.action)}</p>
                    <p className="text-muted-foreground">
                      <TransitionLink href={`/dao/${event.projectId}`} className={cn(ROW_LINK, 'inline')}>
                        <span className={ROW_LINK_TEXT}>{event.projectName || 'Ouvrir le dossier'}</span>
                      </TransitionLink>
                      {' · '}
                      {event.userName}
                      {event.role ? ` (${getRoleLabel(event.role as UserRole)})` : ''}
                      {' · '}
                      <time dateTime={new Date(event.timestamp).toISOString()}>
                        {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true, locale: fr })}
                      </time>
                    </p>
                  </div>
                  <RowChevron className="mt-1" />
                </li>
              ))}
            </ol>
            {onShowMore && (
              <div className="flex justify-center">
                <Button type="button" variant="outline" size="sm" onClick={onShowMore} loading={loadingMore}>
                  Afficher plus d’activité
                </Button>
              </div>
            )}
          </>
        ) : (
          <EmptyState icon={ListX} title="Aucune activité récente" />
        )}
      </CardContent>
    </Card>
  );
}
