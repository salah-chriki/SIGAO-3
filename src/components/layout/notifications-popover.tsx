'use client';

import { useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Bell, MailCheck } from 'lucide-react';
import { useNotificationStore } from '@/stores/notification-store';
import { useAuthStore } from '@/stores/auth-store';
import { ScrollArea } from '../ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { getRoleFullName } from '@/lib/role-labels';
import type { UserRole } from '@/lib/types';
import { Card, CardContent, CardHeader } from '../ui/card';

const NOTIFICATIONS_REFRESH_MS = 2 * 60 * 1000;
/** The panel listed every notification ever received; the recent ones are what people act on. */
const NOTIFICATIONS_SHOWN = 30;

export function NotificationsPopover() {
  const { user } = useAuthStore();
  const { notifications, unreadCount, markAsRead, markAllAsRead, fetchNotifications } = useNotificationStore();
  const signedIn = !!user;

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
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} non lue${unreadCount > 1 ? "s" : ""}` : "Notifications"}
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
        <Card className="border-none shadow-none">
          <CardHeader className="flex flex-row items-center justify-between p-4 border-b">
            <h2 className="font-semibold">Notifications</h2>
            {unreadCount > 0 && (
              <Button variant="link" size="sm" className="h-6 px-0" onClick={handleMarkAllRead}>
                Marquer tout comme lu
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className={notifications.length > 0 ? 'h-96 max-h-[60vh]' : undefined}>
              {notifications.length > 0 ? (
                <div>
                  {notifications.slice(0, NOTIFICATIONS_SHOWN).map(notification => (
                    <TransitionLink
                      href={`/dao/${notification.projectId}`}
                      key={notification.id}
                      onClick={() => !notification.isRead && handleMarkAsRead(notification.id!)}
                      className={cn('block p-4 border-b hover:bg-muted-subtle', !notification.isRead && 'bg-primary-subtle')}
                    >
                      <div className="flex items-start gap-3">
                        {!notification.isRead && (
                          <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                        )}
                        <div className={cn('w-full', notification.isRead && 'pl-5')}>
                          <p className="break-words text-sm">
                            {!notification.isRead && <span className="sr-only">Non lue : </span>}
                            <span className="font-semibold">{notification.actorName}</span>
                            {notification.actorRole && (
                              <span className="text-xs text-muted-foreground">
                                {' '}
                                ({getRoleFullName(notification.actorRole as UserRole)})
                              </span>
                            )}{' '}
                            : {notification.message}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {formatDistanceToNow(new Date(notification.createdAt!), { addSuffix: true, locale: fr })}
                          </p>
                        </div>
                      </div>
                    </TransitionLink>
                  ))}
                  {notifications.length > NOTIFICATIONS_SHOWN && (
                    <p className="p-4 text-center text-xs text-muted-foreground">
                      Les {NOTIFICATIONS_SHOWN} notifications les plus récentes sont affichées.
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
            </ScrollArea>
          </CardContent>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
