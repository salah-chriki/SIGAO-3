
import { create } from 'zustand';
import type { Notification } from '@/lib/types';
import { getApiBaseUrl } from '@/lib/api-config';
import { getNotifications } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: (userId: string) => Promise<void>;
  addNotification: (notificationData: Omit<Notification, 'id' | 'isRead' | 'createdAt'>) => Promise<void>;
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
  fetchNotifications: async (userId) => {
    try {
      const notifications = await getNotifications(userId);
      const sortedNotifications = notifications.sort((a: Notification, b: Notification) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      set({
        notifications: sortedNotifications,
        unreadCount: sortedNotifications.filter((n: Notification) => !n.isRead).length
      });
    } catch (error) {
      console.error(error);
    }
  },
  addNotification: async (notificationData) => {
    try {
      const newNotification = {
        ...notificationData,
        id: `notif-${Date.now()}`,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/notifications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(newNotification),
      });
      if (!response.ok) throw new Error('Failed to add notification');
      // No need to add to state, as the target user will fetch their own notifications.
      // This prevents users from seeing notifications not meant for them.
    } catch (error) {
      console.error(error);
    }
  },
  markAsRead: async (notificationId) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/notifications/${notificationId}/mark-read`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(notificationId),
      });
      if (!response.ok) throw new Error('Failed to mark notification as read');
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
    const unreadIds = notifications.filter(n => !n.isRead && n.userId === userId).map(n => n.id);

    try {
      const { token } = useAuthStore.getState();
      await Promise.all(
        unreadIds.map(id => fetch(`${API_URL}/notifications/${id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ isRead: true }),
        }))
      );

      set(state => ({
        notifications: state.notifications.map(n => ({ ...n, isRead: true })),
        unreadCount: 0
      }));
    } catch (error) {
      console.error(error);
    }
  },
  reset: () => set(initialState),
}));
