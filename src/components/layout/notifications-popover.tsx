'use client';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Bell, MailCheck } from 'lucide-react';
import { useNotificationStore } from '@/stores/notification-store';
import { useUserStore } from '@/stores/user-store';
import { ScrollArea } from '../ui/scroll-area';
import { TransitionLink } from '@/components/shared/transition-link';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardFooter, CardHeader } from '../ui/card';

export function NotificationsPopover() {
    const { currentUser } = useUserStore();
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotificationStore();

    if (!currentUser) return null;

    const handleMarkAsRead = (notificationId: string) => {
        markAsRead(notificationId);
    };

    const handleMarkAllRead = () => {
        markAllAsRead(currentUser.id);
    };

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                    <Bell className="h-5 w-5" />
                    {unreadCount > 0 && (
                        <span className="absolute top-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white">
                            {unreadCount}
                        </span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0">
                <Card className="border-none shadow-none">
                     <CardHeader className="flex flex-row items-center justify-between p-4 border-b">
                        <h3 className="font-semibold">Notifications</h3>
                        {unreadCount > 0 && (
                             <Button variant="link" size="sm" className="p-0 h-auto" onClick={handleMarkAllRead}>
                                Marquer tout comme lu
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent className="p-0">
                        <ScrollArea className="h-96">
                            {notifications.length > 0 ? (
                                <div>
                                    {notifications.map(notification => (
                                        <TransitionLink
                                            href={`/dao/${notification.projectId}`}
                                            key={notification.id}
                                            onClick={() => !notification.isRead && handleMarkAsRead(notification.id)}
                                            className={cn(
                                                "block p-4 border-b hover:bg-muted/50",
                                                !notification.isRead && "bg-primary/5"
                                            )}
                                        >
                                            <div className="flex items-start gap-3">
                                                 {!notification.isRead && (
                                                    <div className="h-2.5 w-2.5 rounded-full bg-primary mt-1.5 shrink-0"></div>
                                                )}
                                                <div className={cn("w-full", notification.isRead && "pl-5")}>
                                                    <p className="text-sm">
                                                        <span className="font-semibold">{notification.actorName}</span> <span className="text-xs text-muted-foreground">({notification.actorRole})</span>: {notification.message}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true, locale: fr })}
                                                    </p>
                                                </div>
                                            </div>
                                        </TransitionLink>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-center p-8">
                                    <MailCheck className="w-12 h-12 text-muted-foreground" />
                                    <h4 className="font-semibold mt-4">Tout est à jour</h4>
                                    <p className="text-sm text-muted-foreground">Vous n'avez aucune nouvelle notification.</p>
                                </div>
                            )}
                        </ScrollArea>
                    </CardContent>
                </Card>
            </PopoverContent>
        </Popover>
    );
}
