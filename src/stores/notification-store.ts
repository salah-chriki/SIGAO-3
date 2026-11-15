import { create } from 'zustand';
import type { Notification } from '@/lib/types';
import { getNotificationFeed, type NotificationFeed } from '@/lib/data';
import { fetchFromApi } from '@/lib/api';
import { logger } from '@/lib/logger';

/**
 * The header bell. `notifications` holds the latest ones only (the API's feed, 30); `total` and `unreadCount` count all
 * of them. It used to hold every notification ever received (SIGAO-API perf/round-4).
 */
interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  /** How many notifications there are in all (the list holds the latest ones) */
  total: number;
  /** The list has been fetched at least once: before that, an empty list means "not loaded", not "none" */
  loaded: boolean;
  /** The last fetch failed (a list loaded earlier is kept) */
  failed: boolean;
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchNotifications: (preloaded?: Promise<NotificationFeed | Notification[]>) => Promise<void>;
  addNotification: (notificationData: Notification) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: (userId: string) => Promise<void>;
  reset: () => void;
}

const initialState = {
  notifications: [],
  unreadCount: 0,
  total: 0,
  loaded: false,
  failed: false,
};

// Returning to the tab fires both `focus` and `visibilitychange`, and the panel refreshes when opened: requests made
// while one is on its way share it instead of each fetching the feed again
let inFlight: Promise<void> | null = null;
/** Bumped by reset (sign-out): an answer for the previous session is dropped */
let generation = 0;

/** Unread and still current: a passed « À vous » turn is not something left to read (the API's unread count agrees) */
export const isUnreadNow = (n: Notification) => !n.isRead && !n.turnPassed;

// An array is the full list (GET my-notifications, still accepted from older callers)
const toFeed = (data: NotificationFeed | Notification[]): NotificationFeed =>
  Array.isArray(data)
    ? { items: data, total: data.length, unreadCount: data.filter(isUnreadNow).length }
    : { items: data?.items ?? [], total: data?.total ?? 0, unreadCount: data?.unreadCount ?? 0 };

export const useNotificationStore = create<NotificationState>((set, get) => ({
  ...initialState,
  fetchNotifications: preloaded => {
    if (!preloaded && inFlight) return inFlight;
    const mine = generation;
    const request = (async () => {
      try {
        const feed = toFeed(await (preloaded ?? getNotificationFeed()));
        if (mine !== generation) return;
        set({
          notifications: feed.items,
          unreadCount: feed.unreadCount,
          total: feed.total,
          loaded: true,
          failed: false,
        });
      } catch (error) {
        if (mine !== generation) return;
        logger.error(error);
        set({ failed: true });
      }
    })();
    if (!preloaded) {
      inFlight = request;
      void request.finally(() => {
        if (inFlight === request) inFlight = null;
      });
    }
    return request;
  },
  addNotification: async notificationData => {
    try {
      await fetchFromApi('notifications', {
        method: 'POST',
        body: JSON.stringify(notificationData),
      });
    } catch (error) {
      logger.error(error);
    }
  },
  markAsRead: async notificationId => {
    try {
      await fetchFromApi(`notifications/${notificationId}/mark-read`, {
        method: 'PATCH',
        body: JSON.stringify(notificationId),
      });
      set(state => {
        // the count covers notifications beyond the list: one fewer when this one was unread
        // (a passed turn was never in the count: the API leaves it out)
        const wasUnread = state.notifications.some(n => n.id === notificationId && isUnreadNow(n));
        return {
          notifications: state.notifications.map(n => (n.id === notificationId ? { ...n, isRead: true } : n)),
          unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
        };
      });
    } catch (error) {
      logger.error(error);
    }
  },
  markAllAsRead: async (_userId: string) => {
    const { notifications, unreadCount } = get();
    if (unreadCount === 0 && !notifications.some(n => !n.isRead)) return;

    try {
      // one request for all of them (it used to send one PATCH per unread notification)
      await fetchFromApi('notifications/my-notifications/mark-all-read', { method: 'PUT' });

      set(state => ({
        notifications: state.notifications.map(n => ({ ...n, isRead: true })),
        unreadCount: 0,
      }));
    } catch (error) {
      logger.error(error);
    }
  },
  reset: () => {
    generation++;
    inFlight = null;
    set(initialState);
  },
}));
