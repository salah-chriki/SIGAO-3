import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useNotificationStore } from '@/stores/notification-store';
import { getNotifications } from '@/lib/data';
import type { Notification, NotificationData, UserRole } from '@/lib/types';

// Mock the API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:5000/api'
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({ token: 'test-token' })
  }
}));

// Mock the data fetching function
vi.mock('@/lib/data', () => ({
  getNotifications: vi.fn()
}));

// Mock fetch for addNotification calls
global.fetch = vi.fn();

describe('Notification Retrieval Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  describe('Integration with /notifications/my-notifications endpoint', () => {
    it('should correctly fetch and display notifications created by role-based targeting', async () => {
      // Mock notifications that would be returned by the backend after role-based creation
      const mockNotifications: Notification[] = [
        {
          id: 'notif-1',
          userId: 'sm-user-1',
          actorId: 'st-user-1',
          actorName: 'John ST',
          actorRole: 'ST',
          projectId: 'project-123',
          projectName: 'Test DAO Project',
          message: 'Le DAO "Test DAO Project" vous a été soumis pour validation.',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'notif-2',
          userId: 'sm-user-1',
          actorId: 'ce-user-1',
          actorName: 'Jane CE',
          actorRole: 'CE',
          projectId: 'project-456',
          projectName: 'Another Project',
          message: 'Le projet "Another Project" nécessite votre attention.',
          isRead: true,
          createdAt: '2024-01-14T15:30:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      // Fetch notifications using the store
      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();

      // Verify notifications are properly loaded and sorted
      expect(state.notifications).toHaveLength(2);
      expect(state.notifications[0].id).toBe('notif-1'); // Most recent first
      expect(state.notifications[1].id).toBe('notif-2');
      
      // Verify unread count is calculated correctly
      expect(state.unreadCount).toBe(1);

      // Verify the getNotifications function was called
      expect(getNotifications).toHaveBeenCalledTimes(1);
    });

    it('should handle empty notification list from backend', async () => {
      vi.mocked(getNotifications).mockResolvedValue([]);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
    });

    it('should handle backend errors during notification retrieval', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getNotifications).mockRejectedValue(new Error('Backend service unavailable'));

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(new Error('Backend service unavailable'));

      consoleErrorSpy.mockRestore();
    });

    it('should properly sort notifications by creation date', async () => {
      const mockNotifications: Notification[] = [
        {
          id: 'notif-old',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Old Project',
          message: 'Old notification',
          isRead: false,
          createdAt: '2024-01-10T10:00:00Z'
        },
        {
          id: 'notif-new',
          userId: 'user-1',
          actorId: 'actor-2',
          projectId: 'project-2',
          projectName: 'New Project',
          message: 'New notification',
          isRead: false,
          createdAt: '2024-01-20T10:00:00Z'
        },
        {
          id: 'notif-middle',
          userId: 'user-1',
          actorId: 'actor-3',
          projectId: 'project-3',
          projectName: 'Middle Project',
          message: 'Middle notification',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(3);
      
      // Should be sorted newest first
      expect(state.notifications[0].id).toBe('notif-new');
      expect(state.notifications[1].id).toBe('notif-middle');
      expect(state.notifications[2].id).toBe('notif-old');
    });
  });

  describe('Notification Management UI Integration', () => {
    it('should correctly mark individual notifications as read', async () => {
      // Setup initial notifications
      const mockNotifications: Notification[] = [
        {
          id: 'notif-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Test Project',
          message: 'Test message',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'notif-2',
          userId: 'user-1',
          actorId: 'actor-2',
          projectId: 'project-2',
          projectName: 'Another Project',
          message: 'Another message',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      
      // Mock successful mark as read API call
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Load notifications
      await useNotificationStore.getState().fetchNotifications();
      
      // Mark one notification as read
      await useNotificationStore.getState().markAsRead('notif-1');

      const state = useNotificationStore.getState();
      
      // Verify the notification is marked as read in the store
      expect(state.notifications[0].isRead).toBe(true);
      expect(state.notifications[1].isRead).toBe(false);
      
      // Verify unread count is updated
      expect(state.unreadCount).toBe(1);

      // Verify API call was made
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications/notif-1/mark-read',
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-token'
          }
        })
      );
    });

    it('should handle errors when marking notifications as read', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Setup initial notifications
      const mockNotifications: Notification[] = [
        {
          id: 'notif-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Test Project',
          message: 'Test message',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      
      // Mock failed mark as read API call
      const mockResponse = { ok: false, status: 500, statusText: 'Internal Server Error' };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Load notifications
      await useNotificationStore.getState().fetchNotifications();
      
      // Attempt to mark notification as read
      await useNotificationStore.getState().markAsRead('notif-1');

      const state = useNotificationStore.getState();
      
      // Verify the notification remains unread in the store
      expect(state.notifications[0].isRead).toBe(false);
      expect(state.unreadCount).toBe(1);

      // Verify error was logged
      expect(consoleErrorSpy).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });

    it('should correctly mark all notifications as read', async () => {
      // Setup initial notifications
      const mockNotifications: Notification[] = [
        {
          id: 'notif-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Test Project 1',
          message: 'Test message 1',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'notif-2',
          userId: 'user-1',
          actorId: 'actor-2',
          projectId: 'project-2',
          projectName: 'Test Project 2',
          message: 'Test message 2',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        },
        {
          id: 'notif-3',
          userId: 'user-1',
          actorId: 'actor-3',
          projectId: 'project-3',
          projectName: 'Test Project 3',
          message: 'Test message 3',
          isRead: true, // Already read
          createdAt: '2024-01-13T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      
      // Mock successful mark as read API calls
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Load notifications
      await useNotificationStore.getState().fetchNotifications();
      
      // Mark all notifications as read for user-1
      await useNotificationStore.getState().markAllAsRead('user-1');

      const state = useNotificationStore.getState();
      
      // Verify all notifications are marked as read
      expect(state.notifications.every(n => n.isRead)).toBe(true);
      expect(state.unreadCount).toBe(0);

      // Verify API calls were made for unread notifications only
      expect(fetch).toHaveBeenCalledTimes(2); // Only for notif-1 and notif-2
    });
  });

  describe('Error Handling with Backend Validation Errors', () => {
    it('should handle validation errors when backend returns 400 for role-based notifications', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ 
          message: 'Invalid role targeting: userRole is required when using role-based targeting' 
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - Invalid role targeting: userRole is required when using role-based targeting');
    });

    it('should handle validation errors when backend returns 422 for missing organizational data', async () => {
      const mockResponse = { 
        ok: false, 
        status: 422,
        statusText: 'Unprocessable Entity',
        json: vi.fn().mockResolvedValue({ 
          message: 'directionId is required for role-based targeting' 
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: '', // Invalid empty directionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 422 Unprocessable Entity - directionId is required for role-based targeting');
    });

    it('should handle backend errors when no users found for role criteria', async () => {
      const mockResponse = { 
        ok: false, 
        status: 404,
        statusText: 'Not Found',
        json: vi.fn().mockResolvedValue({ 
          message: 'No users found with role SM in direction dir-nonexistent and division div-nonexistent' 
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-nonexistent',
        divisionId: 'div-nonexistent',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 404 Not Found - No users found with role SM in direction dir-nonexistent and division div-nonexistent');
    });

    it('should handle malformed JSON responses from backend', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockRejectedValue(new Error('Invalid JSON'))
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 500 Internal Server Error');
    });

    it('should handle network timeouts and connection errors', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('fetch timeout'));

      const notificationData: NotificationData = {
        userRole: 'SOR',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('fetch timeout');
    });
  });

  describe('Backward Compatibility with Existing Notification Display', () => {
    it('should display role-based notifications identically to legacy notifications', async () => {
      // Mock notifications created through both approaches
      const mockNotifications: Notification[] = [
        {
          id: 'legacy-notif',
          userId: 'user-1',
          actorId: 'actor-1',
          actorName: 'Legacy Actor',
          actorRole: 'ST',
          projectId: 'project-1',
          projectName: 'Legacy Project',
          message: 'Legacy notification message',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'role-based-notif',
          userId: 'user-1', // Same user, but created via role-based targeting
          actorId: 'actor-2',
          actorName: 'Role-based Actor',
          actorRole: 'SM',
          projectId: 'project-2',
          projectName: 'Role-based Project',
          message: 'Role-based notification message',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      
      // Both notifications should be treated identically
      expect(state.notifications).toHaveLength(2);
      expect(state.unreadCount).toBe(2);
      
      // Both should have the same structure
      state.notifications.forEach(notification => {
        expect(notification).toHaveProperty('id');
        expect(notification).toHaveProperty('userId');
        expect(notification).toHaveProperty('actorId');
        expect(notification).toHaveProperty('projectId');
        expect(notification).toHaveProperty('projectName');
        expect(notification).toHaveProperty('message');
        expect(notification).toHaveProperty('isRead');
        expect(notification).toHaveProperty('createdAt');
      });
    });

    it('should handle mixed notification types in notification list', async () => {
      const mockNotifications: Notification[] = [
        // Role-based notification (multiple users received this)
        {
          id: 'role-notif-1',
          userId: 'sm-user-1',
          actorId: 'st-user',
          actorName: 'ST User',
          actorRole: 'ST',
          projectId: 'project-1',
          projectName: 'Multi-SM Project',
          message: 'DAO soumis pour validation SM',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        // Legacy notification (single user targeted)
        {
          id: 'legacy-notif-1',
          userId: 'sm-user-1',
          actorId: 'admin-user',
          actorName: 'Admin User',
          actorRole: 'ADMIN',
          projectId: 'project-2',
          projectName: 'Admin Project',
          message: 'Notification administrative spécifique',
          isRead: true,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      
      // Should handle both types seamlessly
      expect(state.notifications).toHaveLength(2);
      expect(state.unreadCount).toBe(1);
      
      // User should not be able to distinguish between notification types
      expect(state.notifications[0].message).toBe('DAO soumis pour validation SM');
      expect(state.notifications[1].message).toBe('Notification administrative spécifique');
    });
  });

  describe('Performance and Reliability', () => {
    it('should handle large notification lists efficiently', async () => {
      // Create a large number of notifications
      const mockNotifications: Notification[] = Array.from({ length: 100 }, (_, index) => ({
        id: `notif-${index}`,
        userId: 'user-1',
        actorId: `actor-${index % 10}`,
        actorName: `Actor ${index % 10}`,
        actorRole: 'ST' as UserRole,
        projectId: `project-${index}`,
        projectName: `Project ${index}`,
        message: `Notification message ${index}`,
        isRead: index % 3 === 0, // Some read, some unread
        createdAt: new Date(2024, 0, 15, 10, 0, index).toISOString() // Each notification 1 second apart
      }));

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      const startTime = Date.now();
      await useNotificationStore.getState().fetchNotifications();
      const endTime = Date.now();

      const state = useNotificationStore.getState();
      
      // Should handle large lists efficiently (under 100ms for processing)
      expect(endTime - startTime).toBeLessThan(100);
      expect(state.notifications).toHaveLength(100);
      
      // Should correctly calculate unread count
      const expectedUnreadCount = mockNotifications.filter(n => !n.isRead).length;
      expect(state.unreadCount).toBe(expectedUnreadCount);
      
      // Should be properly sorted (newest first)
      expect(new Date(state.notifications[0].createdAt).getTime())
        .toBeGreaterThan(new Date(state.notifications[1].createdAt).getTime());
    });

    it('should handle concurrent notification operations', async () => {
      // Setup initial notifications
      const mockNotifications: Notification[] = [
        {
          id: 'notif-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Concurrent Test',
          message: 'Test message',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      
      // Mock successful operations
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Perform concurrent operations
      const operations = [
        useNotificationStore.getState().fetchNotifications(),
        useNotificationStore.getState().markAsRead('notif-1'),
        useNotificationStore.getState().fetchNotifications()
      ];

      await Promise.all(operations);

      // Should handle concurrent operations without errors
      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(1);
    });
  });
});