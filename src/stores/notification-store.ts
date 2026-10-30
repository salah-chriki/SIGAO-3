import { create } from "zustand";
import type { Notification } from "@/lib/types";
import { getNotifications } from "@/lib/data";
import { fetchFromApi } from "@/lib/api";

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchNotifications: (preloaded?: Promise<Notification[]>) => Promise<void>;
  addNotification: (notificationData: Notification) => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: (userId: string) => Promise<void>;
  reset: () => void;
}

const initialState = {
  notifications: [],
  unreadCount: 0,
};

export const useNotificationStore = create<NotificationState>((set, get) => ({
  ...initialState,
  fetchNotifications: async (preloaded) => {
    try {
      const notifications = await (preloaded ?? getNotifications());
      set({
        notifications: notifications,
        unreadCount: notifications.filter((n: Notification) => !n.isRead).length
      });
    } catch (error) {
      console.error(error);
    }
  },
  addNotification: async (notificationData) => {
    try {
      await fetchFromApi("notifications", {
        method: "POST",
        body: JSON.stringify(notificationData),
      });
    } catch (error) {
      console.error(error);
    }
  },
  markAsRead: async (notificationId) => {
    try {
      await fetchFromApi(
        `notifications/${notificationId}/mark-read`,
        {
          method: "PATCH",
          body: JSON.stringify(notificationId),
        }
      );
      set((state) => {
        const newNotifications = state.notifications.map((n) =>
          n.id === notificationId ? { ...n, isRead: true } : n
        );
        return {
          notifications: newNotifications,
          unreadCount: newNotifications.filter((n) => !n.isRead).length,
        };
      });
    } catch (error) {
      console.error(error);
    }
  },
  markAllAsRead: async (userId: string) => {
    const { notifications } = get();
    const unreadIds = notifications
      .filter((n) => !n.isRead && n.userId === userId)
      .map((n) => n.id);

    try {
      await Promise.all(
        unreadIds.map((id) =>
          fetchFromApi(`notifications/${id}`, {
            method: "PATCH",
            body: JSON.stringify({ isRead: true }),
          })
        )
      );

      set((state) => ({
        notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
        unreadCount: 0,
      }));
    } catch (error) {
      console.error(error);
    }
  },
  reset: () => set(initialState),
}));
