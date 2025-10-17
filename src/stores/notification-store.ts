import { create } from "zustand";
import type { Notification } from "@/lib/types";
import { getApiBaseUrl } from "@/lib/api-config";
import { getNotifications } from "@/lib/data";
import { useAuthStore } from "./auth-store";
import { fetchFromApiClient } from "@/lib/api-client";
import { fetchFromApi } from "@/lib/api";

const API_URL = getApiBaseUrl();

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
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
  fetchNotifications: async () => {
    try {
      const notifications = await getNotifications();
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
      const { token } = useAuthStore.getState();
      await fetchFromApiClient(`${API_URL}/notifications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(notificationData),
      });
    } catch (error) {
      console.error(error);
    }
  },
  markAsRead: async (notificationId) => {
    try {
      const { token } = useAuthStore.getState();
      await fetchFromApi(
        `${API_URL}/notifications/${notificationId}/mark-read`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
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
      const { token } = useAuthStore.getState();
      await Promise.all(
        unreadIds.map((id) =>
          fetchFromApi(`${API_URL}/notifications/${id}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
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
