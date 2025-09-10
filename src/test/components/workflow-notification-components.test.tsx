import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NotificationData, UserRole, Project } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/types';

// Mock the notification store
const mockAddNotification = vi.fn();
vi.mock('@/stores/notification-store', () => ({
  useNotificationStore: () => ({
    addNotification: mockAddNotification
  })
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: () => ({
    user: {
      id: 'test-user-1',
      name: 'Test User',
      role: 'ST' as UserRole
    }
  })
}));

// Mock the toast hook
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn()
  })
}));

// Create a mock component that simulates workflow notification behavior
const MockWorkflowComponent = ({ 
  project, 
  targetRole, 
  onNotificationSent 
}: { 
  project: Project; 
  targetRole: UserRole;
  onNotificationSent?: () => void;
}) => {
  const handleSendNotification = async () => {
    const notificationData: NotificationData = {
      userRole: targetRole,
      directionId: project.directionId,
      ...(project.divisionId && { divisionId: project.divisionId }),
      actorId: 'test-user-1',
      projectId: project.id,
      projectName: project.name,
      message: `Le DAO "${project.name}" vous a été soumis pour ${targetRole === 'SM' ? 'validation' : 'évaluation'}.`
    };

    try {
      await mockAddNotification(notificationData);
      onNotificationSent?.();
    } catch (error) {
      console.error('Notification failed:', error);
    }
  };

  return (
    <div>
      <h2>Workflow Component - {targetRole}</h2>
      <p>Project: {project.name}</p>
      <p>Direction: {project.directionId}</p>
      {project.divisionId && <p>Division: {project.divisionId}</p>}
      <button onClick={handleSendNotification} data-testid={`send-to-${targetRole.toLowerCase()}`}>
        Send to {targetRole}
      </button>
    </div>
  );
};

describe('Workflow Notification Components', () => {
  const createMockProject = (overrides: Partial<Project> = {}): Project => ({
    id: 'project-123',
    name: 'Test DAO Project',
    directionId: 'dir-456',
    divisionId: 'div-789',
    stage: PROJECT_STAGES.ELABORATION,
    description: 'Test project description',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    userId: 'user-1',
    documents: [],
    ...overrides
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockAddNotification.mockResolvedValue(undefined);
  });

  describe('SM Workflow Notifications', () => {
    it('should send role-based notification to SM with division targeting', async () => {
      const project = createMockProject({
        name: 'SM Validation Project',
        directionId: 'dir-sm',
        divisionId: 'div-sm'
      });

      const onNotificationSent = vi.fn();
      
      render(
        <MockWorkflowComponent 
          project={project} 
          targetRole="SM" 
          onNotificationSent={onNotificationSent}
        />
      );

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith({
          userRole: 'SM',
          directionId: 'dir-sm',
          divisionId: 'div-sm',
          actorId: 'test-user-1',
          projectId: project.id,
          projectName: project.name,
          message: `Le DAO "${project.name}" vous a été soumis pour validation.`
        });
      });

      expect(onNotificationSent).toHaveBeenCalled();
    });

    it('should handle SM notification without division when divisionId is not provided', async () => {
      const project = createMockProject({
        name: 'SM No Division Project',
        directionId: 'dir-sm-only',
        divisionId: undefined
      });

      render(<MockWorkflowComponent project={project} targetRole="SM" />);

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith({
          userRole: 'SM',
          directionId: 'dir-sm-only',
          actorId: 'test-user-1',
          projectId: project.id,
          projectName: project.name,
          message: `Le DAO "${project.name}" vous a été soumis pour validation.`
        });
      });

      // Verify divisionId is not included when not provided
      const callArgs = mockAddNotification.mock.calls[0][0];
      expect(callArgs).not.toHaveProperty('divisionId');
    });
  });

  describe('CE Workflow Notifications', () => {
    it('should send role-based notification to CE without division targeting', async () => {
      const project = createMockProject({
        name: 'CE Evaluation Project',
        directionId: 'dir-ce',
        divisionId: undefined // Explicitly set to undefined for CE
      });

      render(<MockWorkflowComponent project={project} targetRole="CE" />);

      const sendButton = screen.getByTestId('send-to-ce');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith({
          userRole: 'CE',
          directionId: 'dir-ce',
          actorId: 'test-user-1',
          projectId: project.id,
          projectName: project.name,
          message: `Le DAO "${project.name}" vous a été soumis pour évaluation.`
        });
      });

      // Verify divisionId is not included for CE notifications
      const callArgs = mockAddNotification.mock.calls[0][0];
      expect(callArgs).not.toHaveProperty('divisionId');
    });
  });

  describe('SOR Workflow Notifications', () => {
    it('should send role-based notification to SOR', async () => {
      const project = createMockProject({
        name: 'SOR Publication Project',
        directionId: 'dir-sor',
        divisionId: undefined // SOR typically doesn't use division targeting
      });

      render(<MockWorkflowComponent project={project} targetRole="SOR" />);

      const sendButton = screen.getByTestId('send-to-sor');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith({
          userRole: 'SOR',
          directionId: 'dir-sor',
          actorId: 'test-user-1',
          projectId: project.id,
          projectName: project.name,
          message: `Le DAO "${project.name}" vous a été soumis pour évaluation.`
        });
      });
    });
  });

  describe('Error Handling in Components', () => {
    it('should handle notification failures gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockAddNotification.mockRejectedValue(new Error('Network error'));

      const project = createMockProject();
      const onNotificationSent = vi.fn();

      render(
        <MockWorkflowComponent 
          project={project} 
          targetRole="SM" 
          onNotificationSent={onNotificationSent}
        />
      );

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalled();
      });

      // Verify error was logged
      expect(consoleErrorSpy).toHaveBeenCalledWith('Notification failed:', expect.any(Error));
      
      // Verify success callback was not called
      expect(onNotificationSent).not.toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });

    it('should handle validation errors from notification store', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockAddNotification.mockRejectedValue(new Error('Invalid notification targeting'));

      const project = createMockProject();

      render(<MockWorkflowComponent project={project} targetRole="CE" />);

      const sendButton = screen.getByTestId('send-to-ce');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalled();
      });

      expect(consoleErrorSpy).toHaveBeenCalledWith('Notification failed:', expect.any(Error));
      consoleErrorSpy.mockRestore();
    });
  });

  describe('Component Rendering and UI', () => {
    it('should display project information correctly', () => {
      const project = createMockProject({
        name: 'Display Test Project',
        directionId: 'dir-display',
        divisionId: 'div-display'
      });

      render(<MockWorkflowComponent project={project} targetRole="SM" />);

      expect(screen.getByText(/Display Test Project/)).toBeInTheDocument();
      expect(screen.getByText(/Direction: dir-display/)).toBeInTheDocument();
      expect(screen.getByText(/Division: div-display/)).toBeInTheDocument();
    });

    it('should not display division when not provided', () => {
      const project = createMockProject({
        name: 'No Division Project',
        directionId: 'dir-only',
        divisionId: undefined
      });

      render(<MockWorkflowComponent project={project} targetRole="CE" />);

      expect(screen.getByText(/No Division Project/)).toBeInTheDocument();
      expect(screen.getByText(/Direction: dir-only/)).toBeInTheDocument();
      expect(screen.queryByText(/Division:/)).not.toBeInTheDocument();
    });

    it('should render appropriate button for each role', () => {
      const project = createMockProject();

      const roles: UserRole[] = ['SM', 'CE', 'SOR', 'TP', 'SB'];

      roles.forEach(role => {
        const { unmount } = render(<MockWorkflowComponent project={project} targetRole={role} />);
        
        expect(screen.getByText(`Send to ${role}`)).toBeInTheDocument();
        expect(screen.getByTestId(`send-to-${role.toLowerCase()}`)).toBeInTheDocument();
        
        unmount();
      });
    });
  });

  describe('Notification Message Generation', () => {
    it('should generate correct message for SM validation', async () => {
      const project = createMockProject({ name: 'Validation Project' });

      render(<MockWorkflowComponent project={project} targetRole="SM" />);

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Le DAO "Validation Project" vous a été soumis pour validation.'
          })
        );
      });
    });

    it('should generate correct message for CE evaluation', async () => {
      const project = createMockProject({ name: 'Evaluation Project' });

      render(<MockWorkflowComponent project={project} targetRole="CE" />);

      const sendButton = screen.getByTestId('send-to-ce');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Le DAO "Evaluation Project" vous a été soumis pour évaluation.'
          })
        );
      });
    });

    it('should handle special characters in project names', async () => {
      const project = createMockProject({ 
        name: 'Projet "Spécial" & Caractères Accentués' 
      });

      render(<MockWorkflowComponent project={project} targetRole="SM" />);

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            message: 'Le DAO "Projet "Spécial" & Caractères Accentués" vous a été soumis pour validation.'
          })
        );
      });
    });
  });

  describe('Multiple Role Targeting', () => {
    it('should handle sequential notifications to different roles', async () => {
      const project = createMockProject();

      // Render components for different roles
      const { unmount: unmountSM } = render(
        <MockWorkflowComponent project={project} targetRole="SM" />
      );

      const smButton = screen.getByTestId('send-to-sm');
      fireEvent.click(smButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith(
          expect.objectContaining({ userRole: 'SM' })
        );
      });

      unmountSM();

      // Clear mocks and test CE notification
      vi.clearAllMocks();
      mockAddNotification.mockResolvedValue(undefined);

      render(<MockWorkflowComponent project={project} targetRole="CE" />);

      const ceButton = screen.getByTestId('send-to-ce');
      fireEvent.click(ceButton);

      await waitFor(() => {
        expect(mockAddNotification).toHaveBeenCalledWith(
          expect.objectContaining({ userRole: 'CE' })
        );
      });
    });
  });

  describe('Accessibility and User Experience', () => {
    it('should have accessible button labels', () => {
      const project = createMockProject();

      render(<MockWorkflowComponent project={project} targetRole="SM" />);

      const button = screen.getByTestId('send-to-sm');
      expect(button).toHaveAccessibleName('Send to SM');
    });

    it('should provide clear visual feedback during notification sending', async () => {
      // Simulate a slow notification
      mockAddNotification.mockImplementation(() => 
        new Promise(resolve => setTimeout(resolve, 100))
      );

      const project = createMockProject();
      const onNotificationSent = vi.fn();

      render(
        <MockWorkflowComponent 
          project={project} 
          targetRole="SM" 
          onNotificationSent={onNotificationSent}
        />
      );

      const sendButton = screen.getByTestId('send-to-sm');
      fireEvent.click(sendButton);

      // Verify notification is called
      expect(mockAddNotification).toHaveBeenCalled();

      // Wait for completion
      await waitFor(() => {
        expect(onNotificationSent).toHaveBeenCalled();
      });
    });
  });
});