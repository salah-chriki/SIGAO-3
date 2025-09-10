import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useNotificationStore } from '@/stores/notification-store';
import { getNotifications } from '@/lib/data';
import type { NotificationData, UserRole } from '@/lib/types';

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

// Mock fetch
global.fetch = vi.fn();

describe('Notification Error Handling Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  describe('Backend Validation Error Handling', () => {
    it('should handle 400 Bad Request with detailed error message', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ 
          code: 'INVALID_TARGETING',
          message: 'Invalid notification targeting: must provide either userId or userRole with directionId',
          details: {
            providedFields: ['userRole'],
            missingFields: ['directionId']
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const invalidNotificationData: NotificationData = {
        userRole: 'SM',
        directionId: '', // Invalid empty directionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(invalidNotificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - Invalid notification targeting: must provide either userId or userRole with directionId');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test notification',
            userRole: 'SM',
            directionId: ''
          })
        })
      );
    });

    it('should handle 422 Unprocessable Entity for missing required fields', async () => {
      const mockResponse = { 
        ok: false, 
        status: 422,
        statusText: 'Unprocessable Entity',
        json: vi.fn().mockResolvedValue({ 
          code: 'MISSING_REQUIRED_FIELDS',
          message: 'directionId is required when using role-based targeting',
          details: {
            field: 'directionId',
            constraint: 'required_for_role_targeting'
          }
        })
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
      ).rejects.toThrow('Failed to add notification: 422 Unprocessable Entity - directionId is required when using role-based targeting');
    });

    it('should handle 404 Not Found when no users match role criteria', async () => {
      const mockResponse = { 
        ok: false, 
        status: 404,
        statusText: 'Not Found',
        json: vi.fn().mockResolvedValue({ 
          code: 'NO_USERS_FOUND',
          message: 'No users found with role SM in direction dir-nonexistent',
          details: {
            userRole: 'SM',
            directionId: 'dir-nonexistent',
            usersFound: 0
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-nonexistent',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 404 Not Found - No users found with role SM in direction dir-nonexistent');
    });

    it('should handle 207 Multi-Status for partial failures', async () => {
      const mockResponse = { 
        ok: false, 
        status: 207,
        statusText: 'Multi-Status',
        json: vi.fn().mockResolvedValue({ 
          code: 'PARTIAL_FAILURE',
          message: 'Partial success: 2 of 3 notifications sent successfully',
          details: {
            usersFound: 3,
            notificationsCreated: 2,
            failures: [
              'User sm-user-3: Email delivery failed - service unavailable'
            ]
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Partial Failure Project',
        message: 'Test notification with partial failure'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 207 Multi-Status - Partial success: 2 of 3 notifications sent successfully');
    });

    it('should handle 500 Internal Server Error', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockResolvedValue({ 
          code: 'INTERNAL_ERROR',
          message: 'Database connection failed',
          details: {
            error: 'Connection timeout after 30 seconds'
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Server Error Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 500 Internal Server Error - Database connection failed');
    });
  });

  describe('Network and Connection Error Handling', () => {
    it('should handle network timeout errors', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Network timeout'));

      const notificationData: NotificationData = {
        userRole: 'SOR',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Timeout Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Network timeout');
    });

    it('should handle connection refused errors', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Connection refused'));

      const notificationData: NotificationData = {
        userRole: 'TP',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Connection Error Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Connection refused');
    });

    it('should handle DNS resolution errors', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('DNS resolution failed'));

      const notificationData: NotificationData = {
        userRole: 'SB',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'DNS Error Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('DNS resolution failed');
    });
  });

  describe('Malformed Response Handling', () => {
    it('should handle responses with invalid JSON', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockRejectedValue(new Error('Unexpected token < in JSON at position 0'))
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Invalid JSON Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 500 Internal Server Error');
    });

    it('should handle responses with missing error message', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({}) // Empty response
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Empty Response Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request');
    });

    it('should handle responses with null error data', async () => {
      const mockResponse = { 
        ok: false, 
        status: 422,
        statusText: 'Unprocessable Entity',
        json: vi.fn().mockResolvedValue(null)
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Null Response Project',
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 422 Unprocessable Entity');
    });
  });

  describe('Notification Retrieval Error Handling', () => {
    it('should handle errors when fetching notifications from /my-notifications', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getNotifications).mockRejectedValue(new Error('Failed to fetch notifications'));

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(new Error('Failed to fetch notifications'));

      consoleErrorSpy.mockRestore();
    });

    it('should handle authentication errors during notification retrieval', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getNotifications).mockRejectedValue(new Error('401 Unauthorized'));

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(new Error('401 Unauthorized'));

      consoleErrorSpy.mockRestore();
    });

    it('should handle server errors during notification retrieval', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getNotifications).mockRejectedValue(new Error('500 Internal Server Error'));

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(new Error('500 Internal Server Error'));

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Mark as Read Error Handling', () => {
    it('should handle errors when marking notifications as read', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Setup initial state with notifications
      const mockNotifications = [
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
      await useNotificationStore.getState().fetchNotifications();

      // Mock failed mark as read API call
      const mockResponse = { ok: false, status: 500, statusText: 'Internal Server Error' };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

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

    it('should handle network errors when marking notifications as read', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      
      // Setup initial state
      const mockNotifications = [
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
      await useNotificationStore.getState().fetchNotifications();

      // Mock network error
      vi.mocked(fetch).mockRejectedValue(new Error('Network error'));

      // Attempt to mark notification as read
      await useNotificationStore.getState().markAsRead('notif-1');

      const state = useNotificationStore.getState();
      
      // Verify the notification remains unread
      expect(state.notifications[0].isRead).toBe(false);
      expect(state.unreadCount).toBe(1);

      // Verify error was logged
      expect(consoleErrorSpy).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Resilience and Recovery', () => {
    it('should recover gracefully after temporary network issues', async () => {
      // First call fails
      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network timeout'));
      
      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Recovery Test Project',
        message: 'Test notification'
      };

      // First attempt should fail
      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Network timeout');

      // Second call succeeds
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Second attempt should succeed
      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).resolves.not.toThrow();

      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('should maintain store state consistency during errors', async () => {
      // Setup initial state
      const mockNotifications = [
        {
          id: 'existing-notif',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Existing Project',
          message: 'Existing message',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      await useNotificationStore.getState().fetchNotifications();

      const initialState = useNotificationStore.getState();
      expect(initialState.notifications).toHaveLength(1);
      expect(initialState.unreadCount).toBe(1);

      // Attempt to add notification that fails
      vi.mocked(fetch).mockRejectedValue(new Error('Server error'));

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-2',
        projectName: 'Failed Project',
        message: 'Failed notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Server error');

      // Store state should remain unchanged
      const finalState = useNotificationStore.getState();
      expect(finalState.notifications).toHaveLength(1);
      expect(finalState.unreadCount).toBe(1);
      expect(finalState.notifications[0].id).toBe('existing-notif');
    });

    it('should handle concurrent error scenarios without state corruption', async () => {
      // Setup initial state
      const mockNotifications = [
        {
          id: 'concurrent-notif-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Concurrent Project 1',
          message: 'Concurrent message 1',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'concurrent-notif-2',
          userId: 'user-1',
          actorId: 'actor-2',
          projectId: 'project-2',
          projectName: 'Concurrent Project 2',
          message: 'Concurrent message 2',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      await useNotificationStore.getState().fetchNotifications();

      // Mock different types of failures
      vi.mocked(fetch)
        .mockRejectedValueOnce(new Error('Network timeout'))
        .mockResolvedValueOnce({ ok: false, status: 500, statusText: 'Server Error' } as any);

      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      // Perform concurrent operations that will fail
      const operations = [
        useNotificationStore.getState().markAsRead('concurrent-notif-1'),
        useNotificationStore.getState().markAsRead('concurrent-notif-2')
      ];

      await Promise.allSettled(operations);

      // Store state should remain consistent
      const finalState = useNotificationStore.getState();
      expect(finalState.notifications).toHaveLength(2);
      expect(finalState.notifications.every(n => !n.isRead)).toBe(true);
      expect(finalState.unreadCount).toBe(2);

      consoleErrorSpy.mockRestore();
    });
  });
});