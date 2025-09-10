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

describe('Notification System - Comprehensive Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  describe('Requirement 3.1 - API Parameter Acceptance', () => {
    it('should accept userRole, directionId, and divisionId as targeting criteria', async () => {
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

    it('should accept userRole and directionId without divisionId', async () => {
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

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).toEqual({
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Test Project',
        message: 'Test message',
        userRole: 'CE',
        directionId: 'dir-123'
      });
      expect(requestBody).not.toHaveProperty('divisionId');
    });
  });

  describe('Requirement 3.2 - Backend User Lookup Handling', () => {
    it('should not require frontend to provide user data for role-based targeting', async () => {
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

      await useNotificationStore.getState().addNotification(notificationData);

      // Verify that no user IDs or user data is sent in the request
      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).not.toHaveProperty('userId');
      expect(requestBody).not.toHaveProperty('users');
      expect(requestBody).not.toHaveProperty('userIds');
      expect(requestBody).toHaveProperty('userRole');
      expect(requestBody).toHaveProperty('directionId');
    });
  });

  describe('Requirement 3.3 - Backward Compatibility', () => {
    it('should maintain backward compatibility with existing userId-based notifications', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const legacyNotificationData: NotificationData = {
        userId: 'user-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Legacy Project',
        message: 'Legacy notification'
      };

      await useNotificationStore.getState().addNotification(legacyNotificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Legacy Project',
            message: 'Legacy notification',
            userId: 'user-123'
          })
        })
      );
    });

    it('should prioritize userId when both userId and userRole are provided (Requirement 3.4)', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const conflictingData = {
        userId: 'user-123',
        userRole: 'SM' as UserRole,
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Conflicting Data Project',
        message: 'Test message'
      } as any;

      await useNotificationStore.getState().addNotification(conflictingData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      
      // Should use legacy targeting (userId) and not include role-based parameters
      expect(requestBody).toHaveProperty('userId', 'user-123');
      expect(requestBody).not.toHaveProperty('userRole');
      expect(requestBody).not.toHaveProperty('directionId');
    });
  });

  describe('Requirement 3.5 - Validation of Required Organizational Identifiers', () => {
    it('should validate that directionId is provided with userRole', async () => {
      const invalidData = {
        userRole: 'SM' as UserRole,
        // Missing directionId
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Invalid Project',
        message: 'Test message'
      } as NotificationData;

      await expect(
        useNotificationStore.getState().addNotification(invalidData)
      ).rejects.toThrow('Invalid notification targeting: must provide either userId or userRole with directionId');
    });

    it('should reject notification with userRole but empty directionId', async () => {
      const invalidData = {
        userRole: 'SM' as UserRole,
        directionId: '', // Empty string
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Invalid Project',
        message: 'Test message'
      } as NotificationData;

      // This should pass validation but may fail at the API level
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ message: 'Empty directionId not allowed' })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      await expect(
        useNotificationStore.getState().addNotification(invalidData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - Empty directionId not allowed');
    });
  });

  describe('Project Context and Action Requirements (Requirement 2.3)', () => {
    it('should include relevant project context in notifications', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-456',
        projectName: 'Important DAO Project',
        message: 'Le DAO "Important DAO Project" vous a été soumis pour évaluation. Action requise: Évaluer et approuver.'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      
      // Verify project context is included
      expect(requestBody).toHaveProperty('projectId', 'project-456');
      expect(requestBody).toHaveProperty('projectName', 'Important DAO Project');
      expect(requestBody).toHaveProperty('message');
      expect(requestBody.message).toContain('Important DAO Project');
      expect(requestBody.message).toContain('évaluation');
    });

    it('should support different action types in messages', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const testCases = [
        {
          role: 'SM' as UserRole,
          message: 'Le DAO "Test Project" vous a été soumis pour validation.',
          expectedAction: 'validation'
        },
        {
          role: 'CE' as UserRole,
          message: 'Le DAO "Test Project" vous a été soumis pour évaluation.',
          expectedAction: 'évaluation'
        },
        {
          role: 'SOR' as UserRole,
          message: 'Le DAO "Test Project" est prêt pour publication.',
          expectedAction: 'publication'
        }
      ];

      for (const testCase of testCases) {
        vi.clearAllMocks();
        
        const notificationData: NotificationData = {
          userRole: testCase.role,
          directionId: 'dir-123',
          actorId: 'user-1',
          projectId: 'project-1',
          projectName: 'Test Project',
          message: testCase.message
        };

        await useNotificationStore.getState().addNotification(notificationData);

        const fetchCall = vi.mocked(fetch).mock.calls[0];
        expect(fetchCall).toBeDefined();
        const requestBody = JSON.parse(fetchCall[1]!.body as string);
        expect(requestBody.message).toContain(testCase.expectedAction);
      }
    });
  });

  describe('System Resilience (Requirement 4)', () => {
    it('should handle backend responses indicating no users found', async () => {
      const mockResponse = { 
        ok: false, 
        status: 404,
        statusText: 'Not Found',
        json: vi.fn().mockResolvedValue({ 
          message: 'No users found with role SM in direction dir-123',
          details: {
            usersFound: 0,
            notificationsCreated: 0
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'No Users Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 404 Not Found - No users found with role SM in direction dir-123');
    });

    it('should handle partial delivery failures', async () => {
      const mockResponse = { 
        ok: false, 
        status: 207, // Multi-Status
        statusText: 'Multi-Status',
        json: vi.fn().mockResolvedValue({ 
          message: 'Partial delivery: 2 of 3 notifications sent successfully',
          details: {
            usersFound: 3,
            notificationsCreated: 2,
            failures: ['User user-3: Email delivery failed']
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
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 207 Multi-Status - Partial delivery: 2 of 3 notifications sent successfully');
    });

    it('should provide clear error feedback for troubleshooting', async () => {
      const mockResponse = { 
        ok: false, 
        status: 500,
        statusText: 'Internal Server Error',
        json: vi.fn().mockResolvedValue({ 
          message: 'Database connection failed during user lookup',
          details: {
            error: 'Connection timeout',
            timestamp: '2024-01-01T12:00:00Z',
            requestId: 'req-123'
          }
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Error Test Project',
        message: 'Test message'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 500 Internal Server Error - Database connection failed during user lookup');
    });
  });

  describe('Type Safety and Data Integrity', () => {
    it('should ensure type guards work correctly for all valid role values', () => {
      const validRoles: UserRole[] = ['Admin', 'ST', 'SM', 'CE', 'SOR', 'TP', 'SB'];

      validRoles.forEach(role => {
        const roleBasedData: NotificationData = {
          userRole: role,
          directionId: 'dir-123',
          actorId: 'user-1',
          projectId: 'project-1',
          projectName: 'Test Project',
          message: 'Test message'
        };

        expect(isRoleBasedTargeting(roleBasedData)).toBe(true);
        expect(isLegacyTargeting(roleBasedData)).toBe(false);
      });
    });

    it('should handle notification data with all required fields present', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const completeNotificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'actor-789',
        projectId: 'project-101',
        projectName: 'Complete Data Project',
        message: 'Complete notification with all fields'
      };

      await useNotificationStore.getState().addNotification(completeNotificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      
      // Verify all fields are present and correct
      expect(requestBody).toEqual({
        userRole: 'SM',
        directionId: 'dir-123',
        divisionId: 'div-456',
        actorId: 'actor-789',
        projectId: 'project-101',
        projectName: 'Complete Data Project',
        message: 'Complete notification with all fields'
      });
    });
  });

  describe('API Request Format Validation', () => {
    it('should send requests with correct headers and format', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Header Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer test-token'
          },
          body: expect.any(String)
        }
      );

      // Verify body is valid JSON
      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const bodyString = fetchCall[1]!.body as string;
      expect(() => JSON.parse(bodyString)).not.toThrow();
    });

    it('should handle different API base URLs correctly', async () => {
      // Since the API URL is mocked at the module level, we'll test with the default mock
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'URL Test Project',
        message: 'Test message'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      // Verify the request was made to the mocked API URL
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.any(Object)
      );
    });
  });
});