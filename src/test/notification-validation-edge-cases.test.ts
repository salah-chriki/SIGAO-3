import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useNotificationStore } from '@/stores/notification-store';
import type { NotificationData, UserRole } from '@/lib/types';
import { isRoleBasedTargeting, isLegacyTargeting } from '@/models/notification';

// Mock the API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:5000/api'
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({ token: 'test-token' }))
  }
}));

// Mock the data fetching function
vi.mock('@/lib/data', () => ({
  getNotifications: vi.fn()
}));

// Mock fetch
global.fetch = vi.fn();

describe('Notification Validation Edge Cases', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
    const { useAuthStore } = await import('@/stores/auth-store');
    vi.mocked(useAuthStore.getState).mockReturnValue({ token: 'test-token' });
  });

  describe('Input Validation Edge Cases', () => {
    it('should reject notification with empty string values', async () => {
      const invalidNotificationData = {
        userRole: 'CE' as UserRole,
        directionId: '',
        actorId: '',
        projectId: '',
        projectName: '',
        message: ''
      } as NotificationData;

      // The validation should pass type checking but may fail at runtime
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ message: 'Empty required fields' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await expect(
        useNotificationStore.getState().addNotification(invalidNotificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - Empty required fields');
    });

    it('should handle extremely long string values', async () => {
      const longString = 'a'.repeat(10000);
      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: longString,
        projectName: longString,
        message: longString
      };

      const mockResponse = { 
        ok: false, 
        status: 413,
        statusText: 'Payload Too Large',
        json: vi.fn().mockResolvedValue({ message: 'Request payload too large' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 413 Payload Too Large - Request payload too large');
    });

    it('should handle special characters and unicode in all fields', async () => {
      const specialChars = '🚀 Special "chars" & symbols: <script>alert("xss")</script> 中文 العربية';
      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: `dir-${specialChars}`,
        divisionId: `div-${specialChars}`,
        actorId: `user-${specialChars}`,
        projectId: `project-${specialChars}`,
        projectName: `Project ${specialChars}`,
        message: `Message with ${specialChars}`
      };

      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: `user-${specialChars}`,
            projectId: `project-${specialChars}`,
            projectName: `Project ${specialChars}`,
            message: `Message with ${specialChars}`,
            userRole: 'CE',
            directionId: `dir-${specialChars}`,
            divisionId: `div-${specialChars}`
          })
        })
      );
    });

    it('should handle null and undefined values in optional fields', async () => {
      const notificationData = {
        userRole: 'SM' as UserRole,
        directionId: 'dir-123',
        divisionId: null, // Explicitly null
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      } as any;

      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      
      // Should not include divisionId when it's null
      expect(requestBody).not.toHaveProperty('divisionId');
    });
  });

  describe('Type Guard Edge Cases', () => {
    it('should handle objects with extra properties', () => {
      const dataWithExtraProps = {
        userRole: 'CE' as UserRole,
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message',
        extraProp1: 'should be ignored',
        extraProp2: 123,
        extraProp3: { nested: 'object' }
      } as any;

      expect(isRoleBasedTargeting(dataWithExtraProps)).toBe(true);
      expect(isLegacyTargeting(dataWithExtraProps)).toBe(false);
    });

    it('should handle objects with missing required properties', () => {
      const incompleteRoleData = {
        userRole: 'CE' as UserRole,
        // Missing directionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      } as any;

      expect(isRoleBasedTargeting(incompleteRoleData)).toBe(false);
      expect(isLegacyTargeting(incompleteRoleData)).toBe(false);
    });

    it('should handle objects with wrong property types', () => {
      const wrongTypeData = {
        userRole: 123, // Should be string
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      } as any;

      expect(isRoleBasedTargeting(wrongTypeData)).toBe(true); // Type guards only check existence
      expect(isLegacyTargeting(wrongTypeData)).toBe(false);
    });

    it('should handle arrays and primitive values', () => {
      expect(isRoleBasedTargeting([] as any)).toBe(false);
      expect(isRoleBasedTargeting('string' as any)).toBe(false);
      expect(isRoleBasedTargeting(123 as any)).toBe(false);
      expect(isRoleBasedTargeting(null as any)).toBe(false);
      expect(isRoleBasedTargeting(undefined as any)).toBe(false);

      expect(isLegacyTargeting([] as any)).toBe(false);
      expect(isLegacyTargeting('string' as any)).toBe(false);
      expect(isLegacyTargeting(123 as any)).toBe(false);
      expect(isLegacyTargeting(null as any)).toBe(false);
      expect(isLegacyTargeting(undefined as any)).toBe(false);
    });
  });

  describe('Network and API Edge Cases', () => {
    it('should handle malformed JSON responses', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockResolvedValue('not valid json')
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 500 Internal Server Error');
    });

    it('should handle responses with no content-type', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockRejectedValue(new Error('Unexpected end of JSON input'))
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request');
    });

    it('should handle fetch timeout/abort scenarios', async () => {
      vi.mocked(fetch).mockRejectedValue(new DOMException('The operation was aborted', 'AbortError'));

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('The operation was aborted');
    });

    it('should handle CORS errors', async () => {
      vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to fetch');
    });
  });

  describe('Authentication Edge Cases', () => {
    it('should handle expired tokens', async () => {
      const mockResponse = { 
        ok: false, 
        status: 401,
        statusText: 'Unauthorized',
        json: vi.fn().mockResolvedValue({ message: 'Token expired' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 401 Unauthorized - Token expired');
    });

    it('should handle malformed tokens', async () => {
      const { useAuthStore } = await import('@/stores/auth-store');
      vi.mocked(useAuthStore.getState).mockReturnValue({ token: 'invalid.token.format' });

      const mockResponse = { 
        ok: false, 
        status: 401,
        statusText: 'Unauthorized',
        json: vi.fn().mockResolvedValue({ message: 'Invalid token format' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 401 Unauthorized - Invalid token format');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer invalid.token.format'
          }
        })
      );
    });

    it('should handle empty token strings', async () => {
      const { useAuthStore } = await import('@/stores/auth-store');
      vi.mocked(useAuthStore.getState).mockReturnValue({ token: '' });

      const mockResponse = { 
        ok: false, 
        status: 401,
        statusText: 'Unauthorized',
        json: vi.fn().mockResolvedValue({ message: 'No authorization header' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 401 Unauthorized - No authorization header');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer '
          }
        })
      );
    });
  });

  describe('Concurrent Request Handling', () => {
    it('should handle multiple simultaneous notifications', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notifications: NotificationData[] = Array.from({ length: 5 }, (_, i) => ({
        userRole: 'SM',
        directionId: `dir-${i}`,
        actorId: `user-${i}`,
        projectId: `project-${i}`,
        projectName: `Project ${i}`,
        message: `Message ${i}`
      }));

      const promises = notifications.map(notification =>
        useNotificationStore.getState().addNotification(notification)
      );

      await Promise.all(promises);

      expect(fetch).toHaveBeenCalledTimes(5);

      // Verify each call was made with correct data
      notifications.forEach((notification, index) => {
        const fetchCall = vi.mocked(fetch).mock.calls[index];
        expect(fetchCall).toBeDefined();
        const requestBody = JSON.parse(fetchCall[1]!.body as string);
        expect(requestBody).toMatchObject({
          userRole: notification.userRole,
          directionId: notification.directionId,
          actorId: notification.actorId,
          projectId: notification.projectId,
          projectName: notification.projectName,
          message: notification.message
        });
      });
    });

    it('should handle mixed success and failure in concurrent requests', async () => {
      const successResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      const failureResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ message: 'Validation error' })
      };

      // Alternate between success and failure
      vi.mocked(fetch)
        .mockResolvedValueOnce(successResponse as any)
        .mockResolvedValueOnce(failureResponse as any)
        .mockResolvedValueOnce(successResponse as any)
        .mockResolvedValueOnce(failureResponse as any);

      const notifications: NotificationData[] = Array.from({ length: 4 }, (_, i) => ({
        userRole: 'CE',
        directionId: `dir-${i}`,
        actorId: `user-${i}`,
        projectId: `project-${i}`,
        projectName: `Project ${i}`,
        message: `Message ${i}`
      }));

      const promises = notifications.map(notification =>
        useNotificationStore.getState().addNotification(notification)
      );

      const results = await Promise.allSettled(promises);

      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');
      expect(results[2].status).toBe('fulfilled');
      expect(results[3].status).toBe('rejected');

      if (results[1].status === 'rejected') {
        expect(results[1].reason.message).toContain('Failed to add notification: 400 Bad Request - Validation error');
      }
      if (results[3].status === 'rejected') {
        expect(results[3].reason.message).toContain('Failed to add notification: 400 Bad Request - Validation error');
      }
    });
  });

  describe('Memory and Performance Edge Cases', () => {
    it('should handle large numbers of rapid sequential calls', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      // Send 100 notifications rapidly
      const promises = Array.from({ length: 100 }, () =>
        useNotificationStore.getState().addNotification(notificationData)
      );

      await Promise.all(promises);

      expect(fetch).toHaveBeenCalledTimes(100);
    });

    it('should handle notifications with large payloads', async () => {
      const largeMessage = 'A'.repeat(50000); // 50KB message
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Large Payload Project',
        message: largeMessage
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: expect.stringContaining(largeMessage)
        })
      );
    });
  });
});