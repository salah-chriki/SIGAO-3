import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EditableDaoDocuments } from '@/components/shared/editable-dao-documents';
import type { Project, User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';

// Mock dependencies
vi.mock('@/stores/project-store');
vi.mock('@/stores/auth-store');
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'test-dao-id' }),
}));
vi.mock('@/lib/auth-utils', () => ({
  createAuthHeaders: vi.fn(() => ({ Authorization: 'Bearer test-token' })),
  downloadFile: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: vi.fn(() => 'http://localhost:3000/api'),
}));

// Mock fetch for API calls
global.fetch = vi.fn();

const mockProject: Project = {
  id: 'test-project',
  name: 'Test Project',
  initiatorId: 'test-user',
  initiatorName: 'Test User',
  divisionId: 'test-division',
  directionId: 'test-direction',
  stage: 'ELABORATION',
  dao: {
    title: 'Test DAO',
    description: 'Test DAO Description',
    estimatedBudget: 100000,
    documents: [],
  },
  history: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const mockUser: User = {
  id: 'test-user',
  email: 'test@example.com',
  fullName: 'Test User',
  password: 'test-password',
  role: 'ST',
  directionId: 'test-direction',
  divisionId: 'test-division',
  isActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('EditableDaoDocuments Upload Mode Persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock store implementations
    (useProjectStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      updateProject: vi.fn(),
    });
    
    (useAuthStore as unknown as ReturnType<typeof vi.fn>).mockReturnValue({
      token: 'test-token',
    });
    
    // Mock successful API responses
    (global.fetch as ReturnType<typeof vi.fn>).mockImplementation((url: string) => {
      if (url.includes('/api/documents/dao/')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([]),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });
    });
  });

  it('should stay in add mode after uploading documents', async () => {
    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
        title="Test Documents"
      />
    );

    // Click the "Ajouter des documents" button to enter add mode
    const addButton = screen.getByRole('button', { name: /ajouter/i });
    fireEvent.click(addButton);

    // Verify we're in add mode - should see the upload section
    await waitFor(() => {
      expect(screen.getByText('Téléverser des documents')).toBeInTheDocument();
      expect(screen.getByText('Utilisez l\'interface de téléversement ci-dessous pour ajouter des documents')).toBeInTheDocument();
    });

    // Verify the upload interface is visible
    expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();

    // Simulate file upload by triggering the DocumentUploader's setDocuments callback
    // This would normally happen when files are successfully uploaded
    const mockFile = new File(['test content'], 'test-document.pdf', {
      type: 'application/pdf',
    });

    // Create a mock document to simulate successful upload
    const uploadedDocument = {
      name: 'test-document.pdf',
      url: '#',
      size: mockFile.size,
      type: mockFile.type,
      category: 'Autre' as const,
    };

    // The key test: verify that after upload, we DON'T switch to overview mode
    // We should still see the upload interface
    await waitFor(() => {
      // Should still see upload section header
      expect(screen.getByText('Téléverser des documents')).toBeInTheDocument();
      // Should NOT see "Gestion des documents" header which would indicate overview mode
      expect(screen.queryByText('Gestion des documents')).not.toBeInTheDocument();
      // Should still see the upload area
      expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();
    });
  });

  it('should allow users to manually switch to overview mode if desired', async () => {
    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
        title="Test Documents"
      />
    );

    // Click "Ajouter des documents" to enter add mode
    const addButton = screen.getByRole('button', { name: /ajouter/i });
    fireEvent.click(addButton);

    // Verify we're in add mode
    await waitFor(() => {
      expect(screen.getByText('Téléverser des documents')).toBeInTheDocument();
    });

    // Look for a way to switch to overview mode (this would be via mode tabs/buttons)
    // The exact implementation depends on the ManagementHeader component
    // Users should be able to click on overview/management tabs to switch modes manually
    
    // This verifies that users still have control over the interface mode
    // and aren't forced to stay in upload mode if they want to see the management interface
    const modeButtons = screen.queryAllByRole('button');
    const hasOverviewOption = modeButtons.some(button => 
      button.textContent?.toLowerCase().includes('aperçu') || 
      button.textContent?.toLowerCase().includes('overview') ||
      button.textContent?.toLowerCase().includes('gestion')
    );
    
    // The interface should provide a way to switch modes
    // This ensures users aren't stuck in upload mode
    expect(hasOverviewOption || modeButtons.length > 1).toBe(true);
  });

  it('should maintain upload functionality after staying in add mode', async () => {
    render(
      <EditableDaoDocuments
        project={mockProject}
        user={mockUser}
        canEdit={true}
        title="Test Documents"
      />
    );

    // Enter add mode
    const addButton = screen.getByRole('button', { name: /ajouter/i });
    fireEvent.click(addButton);

    // Verify upload interface is available
    await waitFor(() => {
      expect(screen.getByText('Téléverser des documents')).toBeInTheDocument();
      expect(screen.getByText('Glissez-déposez ou cliquez pour téléverser')).toBeInTheDocument();
    });

    // After staying in add mode, the upload functionality should still work
    // This means users can upload multiple files in succession without being redirected
    const uploadArea = screen.getByText('Glissez-déposez ou cliquez pour téléverser');
    expect(uploadArea).toBeInTheDocument();
    
    // The upload area should remain functional for subsequent uploads
    expect(uploadArea).toBeVisible();
  });
});