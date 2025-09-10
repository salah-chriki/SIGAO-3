
import { create } from 'zustand';
import type { Notification, NotificationData } from '@/lib/types';
import { isRoleBasedTargeting, isLegacyTargeting } from '@/models/notification';
import { getApiBaseUrl } from '@/lib/api-config';
import { getNotifications } from '@/lib/data';
import { useAuthStore } from './auth-store';

const API_URL = getApiBaseUrl();

interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  fetchNotifications: () => Promise<void>;
  addNotification: (notificationData: NotificationData) => Promise<void>;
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
      // Validate targeting approach
      if (!isRoleBasedTargeting(notificationData) && !isLegacyTargeting(notificationData)) {
        throw new Error('Invalid notification targeting: must provide either userId or userRole with directionId');
      }

      // Prepare notification request payload
      let requestPayload: any = {
        actorId: notificationData.actorId,
        projectId: notificationData.projectId,
        projectName: notificationData.projectName,
        message: notificationData.message,
      };

      // Add targeting parameters based on approach
      // Prioritize legacy targeting (userId) for backward compatibility
      if (isLegacyTargeting(notificationData)) {
        // Legacy targeting: include userId for backward compatibility
        requestPayload = {
          ...requestPayload,
          userId: notificationData.userId,
        };
      } else if (isRoleBasedTargeting(notificationData)) {
        // Role-based targeting: include userRole, directionId, and optional divisionId
        requestPayload = {
          ...requestPayload,
          userRole: notificationData.userRole,
          directionId: notificationData.directionId,
          ...(notificationData.divisionId && { divisionId: notificationData.divisionId }),
        };
      }
      
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/notifications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(requestPayload),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData && typeof errorData === 'object' && errorData.message ? ` - ${errorData.message}` : '';
        throw new Error(`Failed to add notification: ${response.status} ${response.statusText}${errorMessage}`);
      }
      
      // No need to add to state, as the target user(s) will fetch their own notifications.
      // This prevents users from seeing notifications not meant for them.
    } catch (error) {
      console.error('Error adding notification:', error);
      throw error; // Re-throw to allow calling code to handle the error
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
