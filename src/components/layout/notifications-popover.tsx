'use client';

import { useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Bell, History, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { isUnreadNow, useNotificationStore } from '@/stores/notification-store';
import { useAuthStore } from '@/stores/auth-store';
import { TransitionLink } from '@/components/shared/transition-link';
import { RowChevron } from '@/components/shared/row-link';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getRoleFullName } from '@/lib/role-labels';
import type { Notification, ProjectStage, UserRole } from '@/lib/types';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';

const NOTIFICATIONS_REFRESH_MS = 2 * 60 * 1000;
/** Listed first, and added by each « Afficher plus »: the recent ones are what people act on */
const NOTIFICATIONS_SHOWN = 10;

export function NotificationsPopover() {
  const { user } = useAuthStore();
  const { notifications, unreadCount, total, loaded, failed, markAsRead, markAllAsRead, fetchNotifications } =
    useNotificationStore();
  const signedIn = !!user;
  const { visible, remaining, more } = useShowMore(notifications, NOTIFICATIONS_SHOWN);

  // The bell used to be loaded only at sign-in: someone who kept SIGAO open all day never saw their turn come.
  // Refreshed when the tab comes back to the front, and every 2 minutes while it is visible.
  useEffect(() => {
    if (!signedIn) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void fetchNotifications();
    };
    const timer = window.setInterval(refresh, NOTIFICATIONS_REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [signedIn, fetchNotifications]);

  if (!user) return null;

  const handleMarkAsRead = (notificationId: string) => {
    markAsRead(notificationId);
  };

  const handleMarkAllRead = () => {
    markAllAsRead(user.id);
  };

  return (
    // Opening the panel refreshes it, like the alerts panel: what it shows is never older than the click
    <Popover onOpenChange={open => open && void fetchNotifications()}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            unreadCount > 0 ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}` : 'Notifications'
          }
        >
          <Bell className="size-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-medium tabular-nums text-destructive-foreground"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between gap-2 border-b p-4">
          <div>
            <h2 className="font-semibold">Notifications</h2>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0
                ? `${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`
                : 'Les étapes qui vous concernent sur vos dossiers'}
            </p>
          </div>
          {unreadCount > 0 && (
            <Button variant="link" size="sm" className="h-auto shrink-0 px-0" onClick={handleMarkAllRead}>
              Tout marquer comme lu
            </Button>
          )}
        </div>
        {!loaded ? (
          // Before the first answer, an empty list is not "no notification"
          failed ? (
            <div className="space-y-3 p-6 text-center text-sm">
              <p className="font-medium">Les notifications n’ont pas pu être chargées.</p>
              <p className="text-muted-foreground">Vérifiez votre connexion, puis réessayez.</p>
              <Button variant="outline" size="sm" onClick={() => void fetchNotifications()}>
                <RefreshCw aria-hidden="true" />
                Réessayer
              </Button>
            </div>
          ) : (
            <p role="status" className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Chargement des notifications…
            </p>
          )
        ) : notifications.length > 0 ? (
          // A plain scroll box: Radix ScrollArea's inner table layout let long lines run under the panel's edge
          <div className="header-panel-scroll overflow-y-auto overscroll-contain">
            <ul aria-label="Notifications">
              {visible.map(notification => (
                <li key={notification.id} className="border-b last:border-b-0">
                  <NotificationItem notification={notification} onOpen={handleMarkAsRead} />
                </li>
              ))}
            </ul>
            <ShowMoreButton remaining={remaining} onClick={more} feminine label="notifications" className="pb-3" />
            {remaining === 0 && total > notifications.length && (
              <p className="border-t p-3 text-center text-xs text-muted-foreground">
                Les {notifications.length} notifications les plus récentes sont affichées.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 p-8 text-center">
            <MailCheck className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 font-medium">Aucune notification</p>
            <p className="text-sm text-muted-foreground">
              Vous serez prévenu ici quand un dossier attendra votre action.
            </p>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** « À vous : … »: the notification announces a turn (SIGAO-API NotificationTurns) */
const isTurn = (message: string) => /^:?\s*À vous/.test(message);

/**
 * One notification, in reading order: which dossier, what happened (the message, as the server wrote it), who did it
 * and when. Unread ones carry a dot and a tint; one whose dossier has moved on since says so, with the stage now,
 * because the step it announced may be done already.
 */
function NotificationItem({ notification, onOpen }: { notification: Notification; onOpen: (id: string) => void }) {
  // a passed turn is no longer news: no dot or tint, and opening it records nothing
  const passed = !!notification.turnPassed;
  const unread = isUnreadNow(notification);
  const stage = notification.projectStage ? STAGE_DISPLAY_NAMES[notification.projectStage as ProjectStage] : undefined;
  // The stored name often carries the role already ("Nom (Service Technique)"), like the history (history-log who())
  const actorRole =
    notification.actorRole && !notification.actorName?.includes('(')
      ? getRoleFullName(notification.actorRole as UserRole)
      : '';
  const title = notification.projectName?.trim();
  // The dossier is the item's title: the message no longer repeats its name ('Le DAO "X" vous a été soumis…' reads
  // 'Le DAO vous a été soumis…')
  let message = notification.message.trim().replace(/^:\s*/, '');
  if (title) {
    for (const quoted of [`"${title}"`, `« ${title} »`, `«${title}»`]) message = message.replace(quoted, '');
    message = message
      .replace(/\s{2,}/g, ' ')
      // the server writes « À vous : X — « titre ». »: without the title, the dash before it is left alone
      .replace(/\s*[—–]\s*(?=[.,]?$)/, '')
      .replace(/\s+([.,])/g, '$1')
      .trim();
  }
  // the turn is over: say so instead of « À vous », which would send the user to a step that is done
  if (passed) message = message.replace(/^À vous\s*:\s*/, 'Plus à votre tour : ');
  return (
    <TransitionLink
      href={`/dao/${notification.projectId}`}
      onClick={() => unread && notification.id && onOpen(notification.id)}
      className={cn(
        'group flex gap-3 p-4 text-sm hover:bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        unread && 'bg-primary-subtle'
      )}
    >
      <span
        className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', unread ? 'bg-primary' : 'bg-transparent')}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 space-y-1">
        {unread && <span className="sr-only">Non lue : </span>}
        <span className={cn('block break-words', unread ? 'font-semibold' : 'font-medium')}>{title || 'Dossier'}</span>
        <span className="block break-words text-foreground">{upperFirst(message)}</span>
        <span className="block break-words text-xs text-muted-foreground">
          {notification.actorName && (
            <>
              {notification.actorName}
              {actorRole && ` (${actorRole})`}
              {' · '}
            </>
          )}
          {notification.createdAt &&
            formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true, locale: fr })}
        </span>
        {passed
          ? stage && <span className="block text-xs text-muted-foreground">Étape actuelle : {stage}</span>
          : // a turn still open is still to do, whatever else happened on the dossier: no « a évolué » warning on it
            notification.projectChangedSince &&
            !isTurn(notification.message) && (
              <span className="flex items-start gap-1 text-xs font-medium text-warning-text">
                <History className="mt-1 h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="break-words">
                  Le dossier a évolué depuis{stage && ` · étape actuelle « ${stage} »`}
                </span>
              </span>
            )}
      </span>
      <RowChevron className="mt-1" />
    </TransitionLink>
  );
}
