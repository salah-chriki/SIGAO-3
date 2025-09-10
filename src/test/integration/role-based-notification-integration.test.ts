import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useNotificationStore } from '@/stores/notification-store';
import type { NotificationData, UserRole, Project } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/types';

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

describe('Role-based Notification Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
  });

  describe('Workflow Integration Scenarios', () => {
    it('should handle DAO submission to SM workflow', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const project: Partial<Project> = {
        id: 'dao-123',
        name: 'Test DAO Project',
        directionId: 'dir-456',
        divisionId: 'div-789',
        stage: PROJECT_STAGES.ELABORATION
      };

      const user = {
        id: 'user-1',
        name: 'John Doe',
        role: 'ST' as UserRole
      };

      // Simulate DAO submission to SM
      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: project.directionId!,
        divisionId: project.divisionId,
        actorId: user.id,
        projectId: project.id!,
        projectName: project.name!,
        message: `Le DAO "${project.name}" vous a été soumis pour validation.`
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer integration-test-token'
          },
          body: JSON.stringify({
            actorId: user.id,
            projectId: project.id,
            projectName: project.name,
            message: `Le DAO "${project.name}" vous a été soumis pour validation.`,
            userRole: 'SM',
            directionId: project.directionId,
            divisionId: project.divisionId
          })
        })
      );
    });

    it('should handle DAO submission to CE workflow', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const project: Partial<Project> = {
        id: 'dao-456',
        name: 'CE Evaluation Project',
        directionId: 'dir-123',
        stage: PROJECT_STAGES.VALIDATION_SM
      };

      const user = {
        id: 'user-2',
        name: 'Jane Smith',
        role: 'SM' as UserRole
      };

      // Simulate DAO submission to CE (no divisionId for CE targeting)
      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: project.directionId!,
        actorId: user.id,
        projectId: project.id!,
        projectName: project.name!,
        message: `Le DAO "${project.name}" vous a été soumis pour évaluation.`
      };

      await useNotificationStore.getState().addNotification(notificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: user.id,
            projectId: project.id,
            projectName: project.name,
            message: `Le DAO "${project.name}" vous a été soumis pour évaluation.`,
            userRole: 'CE',
            directionId: project.directionId
            // No divisionId should be included
          })
        })
      );
    });

    it('should handle multiple workflow transitions in sequence', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const project: Partial<Project> = {
        id: 'dao-789',
        name: 'Multi-stage Project',
        directionId: 'dir-999',
        divisionId: 'div-888'
      };

      const stUser = { id: 'st-user', name: 'ST User', role: 'ST' as UserRole };
      const smUser = { id: 'sm-user', name: 'SM User', role: 'SM' as UserRole };
      const ceUser = { id: 'ce-user', name: 'CE User', role: 'CE' as UserRole };

      // 1. ST submits to SM
      await useNotificationStore.getState().addNotification({
        userRole: 'SM',
        directionId: project.directionId!,
        divisionId: project.divisionId,
        actorId: stUser.id,
        projectId: project.id!,
        projectName: project.name!,
        message: 'DAO soumis pour validation SM'
      });

      // 2. SM approves and sends to CE
      await useNotificationStore.getState().addNotification({
        userRole: 'CE',
        directionId: project.directionId!,
        actorId: smUser.id,
        projectId: project.id!,
        projectName: project.name!,
        message: 'DAO approuvé par SM, soumis pour évaluation CE'
      });

      // 3. CE approves and sends to SOR
      await useNotificationStore.getState().addNotification({
        userRole: 'SOR',
        directionId: project.directionId!,
        actorId: ceUser.id,
        projectId: project.id!,
        projectName: project.name!,
        message: 'DAO approuvé par CE, prêt pour publication'
      });

      // Verify all three notifications were sent
      expect(fetch).toHaveBeenCalledTimes(3);

      // Verify the sequence of calls
      const calls = vi.mocked(fetch).mock.calls;
      
      // First call: ST to SM
      expect(calls[0]).toBeDefined();
      expect(JSON.parse(calls[0][1]!.body as string)).toMatchObject({
        userRole: 'SM',
        directionId: project.directionId,
        divisionId: project.divisionId,
        actorId: stUser.id
      });

      // Second call: SM to CE
      expect(calls[1]).toBeDefined();
      expect(JSON.parse(calls[1][1]!.body as string)).toMatchObject({
        userRole: 'CE',
        directionId: project.directionId,
        actorId: smUser.id
      });
      expect(JSON.parse(calls[1][1]!.body as string)).not.toHaveProperty('divisionId');

      // Third call: CE to SOR
      expect(calls[2]).toBeDefined();
      expect(JSON.parse(calls[2][1]!.body as string)).toMatchObject({
        userRole: 'SOR',
        directionId: project.directionId,
        actorId: ceUser.id
      });
    });
  });

  describe('Error Handling in Workflow Context', () => {
    it('should handle backend validation errors during workflow transitions', async () => {
      const mockResponse = { 
        ok: false, 
        status: 400,
        statusText: 'Bad Request',
        json: vi.fn().mockResolvedValue({ 
          message: 'No users found with role SM in direction dir-123' 
        })
      };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const project: Partial<Project> = {
        id: 'dao-no-users',
        name: 'Project with No SM Users',
        directionId: 'dir-123'
      };

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: project.directionId!,
        actorId: 'user-1',
        projectId: project.id!,
        projectName: project.name!,
        message: 'Test notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Failed to add notification: 400 Bad Request - No users found with role SM in direction dir-123');
    });

    it('should handle network failures during critical workflow transitions', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Network timeout'));

      const project: Partial<Project> = {
        id: 'dao-network-fail',
        name: 'Network Failure Project',
        directionId: 'dir-456'
      };

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: project.directionId!,
        actorId: 'user-1',
        projectId: project.id!,
        projectName: project.name!,
        message: 'Critical workflow notification'
      };

      await expect(
        useNotificationStore.getState().addNotification(notificationData)
      ).rejects.toThrow('Network timeout');
    });

    it('should handle partial backend failures gracefully', async () => {
      const mockResponse = { 
        ok: false, 
        status: 207, // Multi-status
        statusText: 'Multi-Status',
        json: vi.fn().mockResolvedValue({ 
          message: 'Partial success: 2 of 3 notifications sent',
          details: {
            usersFound: 3,
            notificationsCreated: 2,
            failures: ['User user-3 notification failed: email service unavailable']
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
      ).rejects.toThrow('Failed to add notification: 207 Multi-Status - Partial success: 2 of 3 notifications sent');
    });
  });

  describe('Organizational Boundary Testing', () => {
    it('should correctly target users by direction only', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'CE',
        directionId: 'dir-global',
        // No divisionId - should target all CE users in the direction
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Direction-wide Project',
        message: 'Notification for all CE users in direction'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).toEqual({
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Direction-wide Project',
        message: 'Notification for all CE users in direction',
        userRole: 'CE',
        directionId: 'dir-global'
        // No divisionId
      });
    });

    it('should correctly target users by direction and division', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notificationData: NotificationData = {
        userRole: 'SM',
        directionId: 'dir-specific',
        divisionId: 'div-specific',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Division-specific Project',
        message: 'Notification for SM users in specific division'
      };

      await useNotificationStore.getState().addNotification(notificationData);

      const fetchCall = vi.mocked(fetch).mock.calls[0];
      expect(fetchCall).toBeDefined();
      const requestBody = JSON.parse(fetchCall[1]!.body as string);
      expect(requestBody).toEqual({
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Division-specific Project',
        message: 'Notification for SM users in specific division',
        userRole: 'SM',
        directionId: 'dir-specific',
        divisionId: 'div-specific'
      });
    });
  });

  describe('Backward Compatibility Integration', () => {
    it('should maintain compatibility with existing userId-based notifications', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Legacy notification using userId
      const legacyNotificationData: NotificationData = {
        userId: 'specific-user-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Legacy Project',
        message: 'Legacy notification to specific user'
      };

      await useNotificationStore.getState().addNotification(legacyNotificationData);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:5000/api/notifications',
        expect.objectContaining({
          body: JSON.stringify({
            actorId: 'user-1',
            projectId: 'project-1',
            projectName: 'Legacy Project',
            message: 'Legacy notification to specific user',
            userId: 'specific-user-123'
          })
        })
      );
    });

    it('should handle mixed notification types in the same workflow', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      // Send legacy notification
      await useNotificationStore.getState().addNotification({
        userId: 'admin-user-1',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Mixed Workflow Project',
        message: 'Admin notification (legacy)'
      });

      // Send role-based notification
      await useNotificationStore.getState().addNotification({
        userRole: 'SM',
        directionId: 'dir-123',
        actorId: 'user-1',
        projectId: 'project-1',
        projectName: 'Mixed Workflow Project',
        message: 'SM notification (role-based)'
      });

      expect(fetch).toHaveBeenCalledTimes(2);

      // Verify legacy call
      const legacyFetchCall = vi.mocked(fetch).mock.calls[0];
      expect(legacyFetchCall).toBeDefined();
      const legacyCall = JSON.parse(legacyFetchCall[1]!.body as string);
      expect(legacyCall).toHaveProperty('userId', 'admin-user-1');
      expect(legacyCall).not.toHaveProperty('userRole');

      // Verify role-based call
      const roleBasedFetchCall = vi.mocked(fetch).mock.calls[1];
      expect(roleBasedFetchCall).toBeDefined();
      const roleBasedCall = JSON.parse(roleBasedFetchCall[1]!.body as string);
      expect(roleBasedCall).toHaveProperty('userRole', 'SM');
      expect(roleBasedCall).not.toHaveProperty('userId');
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle rapid sequential notifications without interference', async () => {
      const mockResponse = { ok: true, json: vi.fn().mockResolvedValue({}) };
      vi.mocked(fetch).mockResolvedValue(mockResponse as any);

      const notifications: NotificationData[] = [
        {
          userRole: 'SM',
          directionId: 'dir-1',
          actorId: 'user-1',
          projectId: 'project-1',
          projectName: 'Rapid Test 1',
          message: 'Message 1'
        },
        {
          userRole: 'CE',
          directionId: 'dir-2',
          actorId: 'user-2',
          projectId: 'project-2',
          projectName: 'Rapid Test 2',
          message: 'Message 2'
        },
        {
          userRole: 'SOR',
          directionId: 'dir-3',
          actorId: 'user-3',
          projectId: 'project-3',
          projectName: 'Rapid Test 3',
          message: 'Message 3'
        }
      ];

      // Send all notifications rapidly
      const promises = notifications.map(notification =>
        useNotificationStore.getState().addNotification(notification)
      );

      await Promise.all(promises);

      expect(fetch).toHaveBeenCalledTimes(3);

      // Verify each call was made with correct data
      notifications.forEach((notification, index) => {
        const fetchCall = vi.mocked(fetch).mock.calls[index];
        expect(fetchCall).toBeDefined();
        const callBody = JSON.parse(fetchCall[1]!.body as string);
        expect(callBody).toMatchObject({
          userRole: notification.userRole,
          directionId: notification.directionId,
          actorId: notification.actorId,
          projectId: notification.projectId,
          projectName: notification.projectName,
          message: notification.message
        });
      });
    });
  });
});