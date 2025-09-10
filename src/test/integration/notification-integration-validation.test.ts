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
    getState: () => ({ token: 'integration-test-token' })
  }
}));

// Mock the data fetching function
vi.mock('@/lib/data', () => ({
  getNotifications: vi.fn()
}));

// Mock fetch
global.fetch = vi.fn();

describe('Notification Integration Validation Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  describe('Complete Integration Flow Validation', () => {
    it('should validate complete workflow: role-based creation → backend processing → retrieval → display', async () => {
      // Step 1: Mock successful role-based notification creation
      const mockCreateResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValueOnce(mockCreateResponse as any);

      // Create role-based notification
      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'st-user-1',
        projectId: 'project-123',
        projectName: 'Integration Test Project',
        message: 'Le DAO "Integration Test Project" vous a été soumis pour validation.'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      // Verify the API call was made correctly
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer integration-test-token'
          },
          body: JSON.stringify({
            actorId: 'st-user-1',
            projectId: 'project-123',
            projectName: 'Integration Test Project',
            message: 'Le DAO "Integration Test Project" vous a été soumis pour validation.',
            userRole: 'SM',
            directionId: 'dir-123',
            divisionId: 'div-456'
          })
        })
      );

      // Step 2: Mock backend response with notifications created for multiple SM users
      const mockNotifications: Notification[] = [
        {
          id: 'notif-sm-1',
          userId: 'sm-user-1',
          actorId: 'st-user-1',
          actorName: 'Jean Dupont',
          actorRole: 'ST',
          projectId: 'project-123',
          projectName: 'Integration Test Project',
          message: 'Le DAO "Integration Test Project" vous a été soumis pour validation.',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'notif-sm-2',
          userId: 'sm-user-2',
          actorId: 'st-user-1',
          actorName: 'Jean Dupont',
          actorRole: 'ST',
          projectId: 'project-123',
          projectName: 'Integration Test Project',
          message: 'Le DAO "Integration Test Project" vous a été soumis pour validation.',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      // Step 3: Simulate user sm-user-1 fetching their notifications
      vi.mocked(getNotifications).mockResolvedValue([mockNotifications[0]]);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();

      // Step 4: Validate that the notification is properly retrieved and displayed
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0]).toEqual(mockNotifications[0]);
      expect(state.unreadCount).toBe(1);

      // Step 5: Validate notification management functionality
      const mockMarkReadResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValueOnce(mockMarkReadResponse as any);

      await useNotificationStore.getState().markAsRead('notif-sm-1');

      // Verify mark as read API call
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications/notif-sm-1/mark-read',
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer integration-test-token'
          }
        })
      );

      // Verify state update
      const finalState = useNotificationStore.getState();
      expect(finalState.notifications[0].isRead).toBe(true);
      expect(finalState.unreadCount).toBe(0);
    });

    it('should validate backward compatibility with existing userId-based notifications', async () => {
      // Step 1: Create legacy notification
      const mockCreateResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValueOnce(mockCreateResponse as any);

      const legacyNotificationData: NotificationData = {
        userId: 'specific-user-123',
        actorId: 'admin-user',
        projectId: 'legacy-project',
        projectName: 'Legacy Project',
        message: 'Legacy notification message'
      };

      await useNotificationStore.getState().addNotification(legacyNotificationData);

      // Verify legacy API call format
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'admin-user',
            projectId: 'legacy-project',
            projectName: 'Legacy Project',
            message: 'Legacy notification message',
            userId: 'specific-user-123'
          })
        })
      );

      // Step 2: Mock retrieval of legacy notification
      const mockLegacyNotification: Notification = {
        id: 'legacy-notif-1',
        userId: 'specific-user-123',
        actorId: 'admin-user',
        actorName: 'Admin User',
        actorRole: 'ADMIN',
        projectId: 'legacy-project',
        projectName: 'Legacy Project',
        message: 'Legacy notification message',
        isRead: false,
        createdAt: '2024-01-15T10:00:00Z'
      };

      vi.mocked(getNotifications).mockResolvedValue([mockLegacyNotification]);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();

      // Step 3: Validate legacy notification is handled identically
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0]).toEqual(mockLegacyNotification);
      expect(state.unreadCount).toBe(1);
    });

    it('should validate error recovery and resilience', async () => {
      // Step 1: Simulate initial failure
      vi.mocked(fetch).mockRejectedValueOnce(new Error('Network timeout'));

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'resilience-project',
        projectName: 'Resilience Test',
        message: 'Test resilience'
      };

      // First attempt should fail
      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Network timeout');

      // Step 2: Simulate recovery
      const mockSuccessResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValueOnce(mockSuccessResponse as any);

      // Second attempt should succeed
      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).resolves.not.toThrow();

      // Step 3: Validate system continues to work normally
      const mockNotification: Notification = {
        id: 'recovery-notif',
        userId: 'ce-user-1',
        actorId: 'user-1',
        projectId: 'resilience-project',
        projectName: 'Resilience Test',
        message: 'Test resilience',
        isRead: false,
        createdAt: '2024-01-15T10:00:00Z'
      };

      vi.mocked(getNotifications).mockResolvedValue([mockNotification]);

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(1);
      expect(state.notifications[0].projectName).toBe('Resilience Test');
    });
  });

  describe('API Contract Validation', () => {
    it('should validate role-based notification request format', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Test all role-based targeting variations
      const testCases = [
        {
          name: 'Direction-only targeting',
          data: {
            userRole: 'CE' as UserRole,
            directionId: 'dir-123',
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message'
          },
          expectedBody: {
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message',
            userRole: 'CE',
            directionId: 'dir-123'
          }
        },
        {
          name: 'Direction and division targeting',
          data: {
            userRole: 'SM' as UserRole,
            directionId: 'dir-456',
            divisionId: 'div-789',
            actorId: 'user-2',
            projectId: 'project-2',
            projectName: 'Division Project',
            message: 'Division message'
          },
          expectedBody: {
            actorId: 'user-2',
            projectId: 'project-2',
            projectName: 'Division Project',
            message: 'Division message',
            userRole: 'SM',
            directionId: 'dir-456',
            divisionId: 'div-789'
          }
        }
      ];

      for (const testCase of testCases) {
        vi.clearAllMocks();
        
        await useNotificationStore.getState().addNotification(testCase.data);

        expect(fetch).toHaveBeenCalledWith(
          'http://localhost:5000/api/notifications',
          expect.objectContaining({
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer integration-test-token'
            },
            body: JSON.stringify(testCase.expectedBody)
          })
        );
      }
    });

    it('should validate notification retrieval endpoint integration', async () => {
      // Mock various notification scenarios
      const mockNotifications: Notification[] = [
        {
          id: 'mixed-1',
          userId: 'user-1',
          actorId: 'actor-1',
          actorName: 'Actor One',
          actorRole: 'ST',
          projectId: 'project-1',
          projectName: 'Mixed Project 1',
          message: 'Role-based notification',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'mixed-2',
          userId: 'user-1',
          actorId: 'actor-2',
          actorName: 'Actor Two',
          actorRole: 'ADMIN',
          projectId: 'project-2',
          projectName: 'Mixed Project 2',
          message: 'Legacy notification',
          isRead: true,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      await useNotificationStore.getState().fetchNotifications();

      // Validate getNotifications was called correctly
      expect(getNotifications).toHaveBeenCalledTimes(1);

      const state = useNotificationStore.getState();

      // Validate response processing
      expect(state.notifications).toHaveLength(2);
      expect(state.notifications[0].id).toBe('mixed-1'); // Newest first
      expect(state.notifications[1].id).toBe('mixed-2');
      expect(state.unreadCount).toBe(1);

      // Validate notification structure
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
  });

  describe('Error Handling Validation', () => {
    it('should validate comprehensive error handling scenarios', async () => {
      const errorScenarios = [
        {
          name: 'Backend validation error',
          mockResponse: {
            ok: false,
            status: 400,
            statusText: 'Bad Request',
            json: vi.fn().mockResolvedValue({ message: 'Invalid targeting parameters' })
          },
          expectedError: 'Failed to add notification: 400 Bad Request - Invalid targeting parameters'
        },
        {
          name: 'No users found',
          mockResponse: {
            ok: false,
            status: 404,
            statusText: 'Not Found',
            json: vi.fn().mockResolvedValue({ message: 'No users found with specified criteria' })
          },
          expectedError: 'Failed to add notification: 404 Not Found - No users found with specified criteria'
        },
        {
          name: 'Server error',
          mockResponse: {
            ok: false,
            status: 500,
            statusText: 'Internal Server Error',
            json: vi.fn().mockResolvedValue({ message: 'Database connection failed' })
          },
          expectedError: 'Failed to add notification: 500 Internal Server Error - Database connection failed'
        },
        {
          name: 'Malformed response',
          mockResponse: {
            ok: false,
            status: 422,
            statusText: 'Unprocessable Entity',
            json: vi.fn().mockResolvedValue(null)
          },
          expectedError: 'Failed to add notification: 422 Unprocessable Entity'
        }
      ];

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'error-project',
        projectName: 'Error Test',
        message: 'Error test message'
      };

      for (const scenario of errorScenarios) {
        vi.mocked(fetch).mockResolvedValueOnce(scenario.mockResponse as any);

        await expect(
          useNotificationStore.getState().addNotification(notificationData)
        ).rejects.toThrow(scenario.expectedError);
      }
    });

    it('should validate notification retrieval error handling', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      // Test retrieval error
      vi.mocked(getNotifications).mockRejectedValue(new Error('Retrieval failed'));

      await useNotificationStore.getState().fetchNotifications();

      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(0);
      expect(state.unreadCount).toBe(0);
      expect(consoleErrorSpy).toHaveBeenCalledWith(new Error('Retrieval failed'));

      consoleErrorSpy.mockRestore();
    });

    it('should validate mark as read error handling', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      // Setup initial notification
      const mockNotification: Notification = {
        id: 'mark-read-test',
        userId: 'user-1',
        actorId: 'actor-1',
        projectId: 'project-1',
        projectName: 'Mark Read Test',
        message: 'Test message',
        isRead: false,
        createdAt: '2024-01-15T10:00:00Z'
      };

      vi.mocked(getNotifications).mockResolvedValue([mockNotification]);
      await useNotificationStore.getState().fetchNotifications();

      // Mock mark as read failure
      const mockErrorResponse = { ok: false, status: 500, statusText: 'Server Error' };
      vi.mocked(fetch).mockResolvedValue(mockErrorResponse as any);

      await useNotificationStore.getState().markAsRead('mark-read-test');

      const state = useNotificationStore.getState();
      expect(state.notifications[0].isRead).toBe(false); // Should remain unread
      expect(state.unreadCount).toBe(1);
      expect(consoleErrorSpy).toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Performance and Scalability Validation', () => {
    it('should validate performance with realistic notification volumes', async () => {
      // Create realistic notification set (50 notifications)
      const mockNotifications: Notification[] = Array.from({ length: 50 }, (_, index) => ({
        id: `perf-notif-${index}`,
        userId: 'user-1',
        actorId: `actor-${index % 5}`,
        actorName: `Actor ${index % 5}`,
        actorRole: ['ST', 'SM', 'CE', 'SOR', 'TP'][index % 5] as UserRole,
        projectId: `project-${index}`,
        projectName: `Performance Project ${index}`,
        message: `Performance test notification ${index}`,
        isRead: index % 4 === 0, // 25% read
        createdAt: new Date(2024, 0, 15, 10, 0, index).toISOString()
      }));

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);

      const startTime = Date.now();
      await useNotificationStore.getState().fetchNotifications();
      const endTime = Date.now();

      const state = useNotificationStore.getState();

      // Validate performance (should be under 50ms for 50 notifications)
      expect(endTime - startTime).toBeLessThan(50);

      // Validate correctness
      expect(state.notifications).toHaveLength(50);
      expect(state.unreadCount).toBe(mockNotifications.filter(n => !n.isRead).length);

      // Validate sorting (newest first)
      for (let i = 0; i < state.notifications.length - 1; i++) {
        const current = new Date(state.notifications[i].createdAt).getTime();
        const next = new Date(state.notifications[i + 1].createdAt).getTime();
        expect(current).toBeGreaterThanOrEqual(next);
      }
    });

    it('should validate concurrent operations handling', async () => {
      // Setup initial state
      const mockNotifications: Notification[] = [
        {
          id: 'concurrent-1',
          userId: 'user-1',
          actorId: 'actor-1',
          projectId: 'project-1',
          projectName: 'Concurrent Test 1',
          message: 'Concurrent message 1',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'concurrent-2',
          userId: 'user-1',
          actorId: 'actor-2',
          projectId: 'project-2',
          projectName: 'Concurrent Test 2',
          message: 'Concurrent message 2',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      vi.mocked(getNotifications).mockResolvedValue(mockNotifications);
      
      // Mock successful operations
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Perform concurrent operations
      const operations = [
        useNotificationStore.getState().fetchNotifications(),
        useNotificationStore.getState().markAsRead('concurrent-1'),
        useNotificationStore.getState().markAsRead('concurrent-2')
      ];

      await Promise.all(operations);

      // Validate final state consistency
      const state = useNotificationStore.getState();
      expect(state.notifications).toHaveLength(2);
      
      // Both notifications should be marked as read
      expect(state.notifications.every(n => n.isRead)).toBe(true);
      expect(state.unreadCount).toBe(0);
    });
  });
});