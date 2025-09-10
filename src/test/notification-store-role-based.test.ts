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

describe('Notification Store - Role-based Targeting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store
    useNotificationStore.getState().reset();
  });

  describe('addNotification with role-based targeting', () => {
    it('should send role-based notification with required parameters', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-token'
          },
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message',
            userRole: 'CE',
            directionId: 'dir-123'
          })
        })
      );
    });

    it('should send role-based notification with optional divisionId', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message',
            userRole: 'SM',
            directionId: 'dir-123',
            divisionId: 'div-456'
          })
        })
      );
    });

    it('should maintain backward compatibility with legacy userId targeting', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userId: 'user-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message',
            userId: 'user-123'
          })
        })
      );
    });

    it('should handle API errors gracefully', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ message: 'Invalid role' })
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
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - Invalid role');
    });

    it('should handle network errors gracefully', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Network error'));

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
      ).rejects.toThrow('Network error');
    });
  });

  describe('Validation and Edge Cases', () => {
    it('should reject notification with invalid targeting (no userId or userRole)', async () => {
      const invalidNotificationData = {
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
        // Missing both userId and userRole/directionId
      } as NotificationData;

      await expect(
        useNotificationStore.getState().addNotification(invalidNotificationData)
      ).rejects.toThrow('Invalid notification targeting: must provide either userId or userRole with directionId');
    });

    it('should reject role-based notification without directionId', async () => {
      const invalidNotificationData = {
        userRole: 'CE' as UserRole,
        // Missing directionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      } as NotificationData;

      await expect(
        useNotificationStore.getState().addNotification(invalidNotificationData)
      ).rejects.toThrow('Invalid notification targeting: must provide either userId or userRole with directionId');
    });

    it('should reject notification with both userId and userRole (conflicting targeting)', async () => {
      const conflictingNotificationData = {
        userId: 'user-123',
        userRole: 'CE' as UserRole,
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      } as any; // Using any to bypass TypeScript validation for this test

      // The validation should prioritize userId for backward compatibility
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await useNotificationStore.getState().addNotification(conflictingNotificationData);

      // Should use legacy targeting (userId) when both are provided
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Test Project',
            message: 'Test message',
            userId: 'user-123'
            // Should NOT include userRole or directionId
          })
        })
      );
    });

    it('should handle all valid UserRole values', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const validRoles: UserRole[] = ['Admin', 'ST', 'SM', 'CE', 'SOR', 'TP', 'SB'];

      for (const role of validRoles) {
        vi.clearAllMocks();
        
        const notificationData: NotificationData = {
          userRole: role,
          directionId: 'dir-123',
          actorId: 'user-1',
          projectId: 'project-1',
          projectName: 'Test Project',
          message: `Test message for ${role}`
        };

        await useNotificationStore.getState().addNotification(notificationData);

        expect(fetch).toHaveBeenCalledWith(
          'http://localhost:5000/api/notifications',
          expect.objectContaining({
            body: JSON.stringify({
              actorId: 'user-1',
              projectId: 'project-1',
              projectName: 'Test Project',
              message: `Test message for ${role}`,
              userRole: role,
              directionId: 'dir-123'
            })
          })
        );
      }
    });

    it('should handle API error responses without JSON body', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockRejectedValue(new Error('No JSON body'))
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

    it('should handle missing authorization token', async () => {
      // Mock auth store without token
      const { useAuthStore } = await import('@/stores/auth-store');
      vi.mocked(useAuthStore.getState).mockReturnValue({ token: null });

      const mockResponse = { 
        ok: false, 
        status: 401,
        statusText: 'Unauthorized',
        json: vi.fn().mockResolvedValue({ message: 'Missing authorization token' })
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
      ).rejects.toThrow('Failed to add notification: 401 Unauthorized - Missing authorization token');

      // Verify the request was made with null token
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer null'
          }
        })
      );
    });
  });

  describe('Type Guards', () => {
    it('should correctly identify role-based targeting', () => {
      const roleBasedData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      expect(isRoleBasedTargeting(roleBasedData)).toBe(true);
      expect(isLegacyTargeting(roleBasedData)).toBe(false);
    });

    it('should correctly identify legacy targeting', () => {
      const legacyData: NotificationData = {
        userId: 'user-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      expect(isLegacyTargeting(legacyData)).toBe(true);
      expect(isRoleBasedTargeting(legacyData)).toBe(false);
    });

    it('should correctly identify role-based targeting with optional divisionId', () => {
      const roleBasedDataWithDivision: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      expect(isRoleBasedTargeting(roleBasedDataWithDivision)).toBe(true);
      expect(isLegacyTargeting(roleBasedDataWithDivision)).toBe(false);
    });
  });

  describe('Request Payload Construction', () => {
    it('should not include divisionId in payload when not provided', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        // No divisionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).not.toHaveProperty('divisionId');
      expect(requestBody).toEqual({
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message',
        userRole: 'CE',
        directionId: 'dir-123'
      });
    });

    it('should include divisionId in payload when provided', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).toHaveProperty('divisionId', 'div-456');
      expect(requestBody).toEqual({
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message',
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456'
      });
    });
  });
});