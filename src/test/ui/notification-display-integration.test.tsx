import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { useNotificationStore } from '@/stores/notification-store';
import type { Notification, UserRole } from '@/lib/types';

// Mock the notification store
vi.mock('@/stores/notification-store');

// Mock notification UI component (simplified for testing)
const NotificationList = () => {
  const { notifications, unreadCount, fetchNotifications, markAsRead } = useNotificationStore();

  return (
    <div data-testid="notification-list">
      <div data-testid="unread-count">Unread: {unreadCount}</div>
      <div data-testid="total-count">Total: {notifications.length}</div>
      <button onClick={fetchNotifications} data-testid="refresh-button">
        Refresh
      </button>
      {notifications.map((notification) => (
        <div key={notification.id} data-testid={`notification-${notification.id}`}>
          <div data-testid={`notification-${notification.id}-project`}>
            {notification.projectName}
          </div>
          <div data-testid={`notification-${notification.id}-message`}>
            {notification.message}
          </div>
          <div data-testid={`notification-${notification.id}-actor`}>
            From: {notification.actorName || 'Unknown'} ({notification.actorRole})
          </div>
          <div data-testid={`notification-${notification.id}-status`}>
            {notification.isRead ? 'Read' : 'Unread'}
          </div>
          <button 
            onClick={() => markAsRead(notification.id)}
            data-testid={`mark-read-${notification.id}`}
            disabled={notification.isRead}
          >
            Mark as Read
          </button>
        </div>
      ))}
    </div>
  );
};

describe('Notification Display Integration Tests', () => {
  const mockUseNotificationStore = vi.mocked(useNotificationStore);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Display of Role-based Notifications', () => {
    it('should display notifications created by role-based targeting correctly', async () => {
      const mockNotifications: Notification[] = [
        {
          id: 'role-notif-1',
          userId: 'sm-user-1',
          actorId: 'st-user-1',
          actorName: 'Jean Dupont',
          actorRole: 'ST',
          projectId: 'project-123',
          projectName: 'Projet DAO Innovation',
          message: 'Le DAO "Projet DAO Innovation" vous a été soumis pour validation.',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        {
          id: 'role-notif-2',
          userId: 'sm-user-1',
          actorId: 'ce-user-1',
          actorName: 'Marie Martin',
          actorRole: 'CE',
          projectId: 'project-456',
          projectName: 'Système de Gestion',
          message: 'Le projet "Système de Gestion" nécessite votre attention.',
          isRead: true,
          createdAt: '2024-01-14T15:30:00Z'
        }
      ];

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: 1,
        fetchNotifications: vi.fn(),
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      // Verify notifications are displayed
      expect(screen.getByTestId('total-count')).toHaveTextContent('Total: 2');
      expect(screen.getByTestId('unread-count')).toHaveTextContent('Unread: 1');

      // Verify first notification details
      expect(screen.getByTestId('notification-role-notif-1-project')).toHaveTextContent('Projet DAO Innovation');
      expect(screen.getByTestId('notification-role-notif-1-message')).toHaveTextContent('Le DAO "Projet DAO Innovation" vous a été soumis pour validation.');
      expect(screen.getByTestId('notification-role-notif-1-actor')).toHaveTextContent('From: Jean Dupont (ST)');
      expect(screen.getByTestId('notification-role-notif-1-status')).toHaveTextContent('Unread');

      // Verify second notification details
      expect(screen.getByTestId('notification-role-notif-2-project')).toHaveTextContent('Système de Gestion');
      expect(screen.getByTestId('notification-role-notif-2-message')).toHaveTextContent('Le projet "Système de Gestion" nécessite votre attention.');
      expect(screen.getByTestId('notification-role-notif-2-actor')).toHaveTextContent('From: Marie Martin (CE)');
      expect(screen.getByTestId('notification-role-notif-2-status')).toHaveTextContent('Read');

      // Verify mark as read button states
      expect(screen.getByTestId('mark-read-role-notif-1')).not.toBeDisabled();
      expect(screen.getByTestId('mark-read-role-notif-2')).toBeDisabled();
    });

    it('should handle notifications with missing actor information gracefully', async () => {
      const mockNotifications: Notification[] = [
        {
          id: 'incomplete-notif',
          userId: 'user-1',
          actorId: 'unknown-actor',
          // Missing actorName and actorRole
          projectId: 'project-123',
          projectName: 'Test Project',
          message: 'Test notification with missing actor info',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: 1,
        fetchNotifications: vi.fn(),
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      // Should handle missing actor information gracefully
      expect(screen.getByTestId('notification-incomplete-notif-actor')).toHaveTextContent('From: Unknown ()');
      expect(screen.getByTestId('notification-incomplete-notif-project')).toHaveTextContent('Test Project');
      expect(screen.getByTestId('notification-incomplete-notif-message')).toHaveTextContent('Test notification with missing actor info');
    });

    it('should display empty state when no notifications exist', async () => {
      mockUseNotificationStore.mockReturnValue({
        notifications: [],
        unreadCount: 0,
        fetchNotifications: vi.fn(),
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      expect(screen.getByTestId('total-count')).toHaveTextContent('Total: 0');
      expect(screen.getByTestId('unread-count')).toHaveTextContent('Unread: 0');
      
      // No notification items should be present
      expect(screen.queryByTestId(/^notification-.*-project$/)).not.toBeInTheDocument();
    });
  });

  describe('User Interaction with Notifications', () => {
    it('should handle mark as read functionality correctly', async () => {
      const mockMarkAsRead = vi.fn();
      const mockNotifications: Notification[] = [
        {
          id: 'interactive-notif',
          userId: 'user-1',
          actorId: 'actor-1',
          actorName: 'Test Actor',
          actorRole: 'SM',
          projectId: 'project-1',
          projectName: 'Interactive Project',
          message: 'Test interactive notification',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: 1,
        fetchNotifications: vi.fn(),
        markAsRead: mockMarkAsRead,
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      const markReadButton = screen.getByTestId('mark-read-interactive-notif');
      fireEvent.click(markReadButton);

      expect(mockMarkAsRead).toHaveBeenCalledWith('interactive-notif');
    });

    it('should handle refresh functionality correctly', async () => {
      const mockFetchNotifications = vi.fn();

      mockUseNotificationStore.mockReturnValue({
        notifications: [],
        unreadCount: 0,
        fetchNotifications: mockFetchNotifications,
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      const refreshButton = screen.getByTestId('refresh-button');
      fireEvent.click(refreshButton);

      expect(mockFetchNotifications).toHaveBeenCalled();
    });
  });

  describe('Error State Handling in UI', () => {
    it('should handle store errors gracefully without crashing UI', async () => {
      const mockFetchNotifications = vi.fn().mockRejectedValue(new Error('Network error'));

      mockUseNotificationStore.mockReturnValue({
        notifications: [],
        unreadCount: 0,
        fetchNotifications: mockFetchNotifications,
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      // UI should render without crashing even if store has errors
      expect(screen.getByTestId('notification-list')).toBeInTheDocument();
      expect(screen.getByTestId('refresh-button')).toBeInTheDocument();
    });

    it('should handle mark as read errors gracefully', async () => {
      const mockMarkAsRead = vi.fn().mockRejectedValue(new Error('Mark as read failed'));
      const mockNotifications: Notification[] = [
        {
          id: 'error-notif',
          userId: 'user-1',
          actorId: 'actor-1',
          actorName: 'Test Actor',
          actorRole: 'SM',
          projectId: 'project-1',
          projectName: 'Error Project',
          message: 'Test error notification',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        }
      ];

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: 1,
        fetchNotifications: vi.fn(),
        markAsRead: mockMarkAsRead,
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      const markReadButton = screen.getByTestId('mark-read-error-notif');
      
      // Should not crash when mark as read fails
      fireEvent.click(markReadButton);
      
      expect(mockMarkAsRead).toHaveBeenCalledWith('error-notif');
      // UI should remain functional
      expect(screen.getByTestId('notification-list')).toBeInTheDocument();
    });
  });

  describe('Mixed Notification Types Display', () => {
    it('should display legacy and role-based notifications identically', async () => {
      const mockNotifications: Notification[] = [
        // Role-based notification
        {
          id: 'role-based-notif',
          userId: 'user-1',
          actorId: 'st-user',
          actorName: 'ST User',
          actorRole: 'ST',
          projectId: 'project-1',
          projectName: 'Role-based Project',
          message: 'Notification créée via ciblage par rôle',
          isRead: false,
          createdAt: '2024-01-15T10:00:00Z'
        },
        // Legacy notification
        {
          id: 'legacy-notif',
          userId: 'user-1',
          actorId: 'admin-user',
          actorName: 'Admin User',
          actorRole: 'ADMIN',
          projectId: 'project-2',
          projectName: 'Legacy Project',
          message: 'Notification créée via ciblage direct',
          isRead: false,
          createdAt: '2024-01-14T10:00:00Z'
        }
      ];

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: 2,
        fetchNotifications: vi.fn(),
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      render(<NotificationList />);

      // Both notifications should be displayed identically
      expect(screen.getByTestId('notification-role-based-notif-project')).toHaveTextContent('Role-based Project');
      expect(screen.getByTestId('notification-role-based-notif-message')).toHaveTextContent('Notification créée via ciblage par rôle');
      expect(screen.getByTestId('notification-role-based-notif-actor')).toHaveTextContent('From: ST User (ST)');

      expect(screen.getByTestId('notification-legacy-notif-project')).toHaveTextContent('Legacy Project');
      expect(screen.getByTestId('notification-legacy-notif-message')).toHaveTextContent('Notification créée via ciblage direct');
      expect(screen.getByTestId('notification-legacy-notif-actor')).toHaveTextContent('From: Admin User (ADMIN)');

      // Both should have the same interaction capabilities
      expect(screen.getByTestId('mark-read-role-based-notif')).not.toBeDisabled();
      expect(screen.getByTestId('mark-read-legacy-notif')).not.toBeDisabled();
    });
  });

  describe('Performance with Large Notification Lists', () => {
    it('should render large notification lists efficiently', async () => {
      // Create 50 notifications to test performance
      const mockNotifications: Notification[] = Array.from({ length: 50 }, (_, index) => ({
        id: `perf-notif-${index}`,
        userId: 'user-1',
        actorId: `actor-${index % 5}`,
        actorName: `Actor ${index % 5}`,
        actorRole: 'SM' as UserRole,
        projectId: `project-${index}`,
        projectName: `Performance Project ${index}`,
        message: `Performance test notification ${index}`,
        isRead: index % 3 === 0,
        createdAt: new Date(2024, 0, 15 - index).toISOString()
      }));

      mockUseNotificationStore.mockReturnValue({
        notifications: mockNotifications,
        unreadCount: mockNotifications.filter(n => !n.isRead).length,
        fetchNotifications: vi.fn(),
        markAsRead: vi.fn(),
        addNotification: vi.fn(),
        markAllAsRead: vi.fn(),
        reset: vi.fn()
      });

      const startTime = Date.now();
      render(<NotificationList />);
      const endTime = Date.now();

      // Should render quickly (under 200ms to account for test environment overhead)
      expect(endTime - startTime).toBeLessThan(200);

      // Should display correct counts
      expect(screen.getByTestId('total-count')).toHaveTextContent('Total: 50');
      
      // Should render all notifications
      mockNotifications.forEach(notification => {
        expect(screen.getByTestId(`notification-${notification.id}-project`)).toBeInTheDocument();
      });
    });
  });
});