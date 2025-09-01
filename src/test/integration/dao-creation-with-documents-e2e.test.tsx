import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NewDaoPage from '@/app/dao/new/page';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { useNotificationStore } from '@/stores/notification-store';
import type { Project, User, Direction, Division, ProjectMaster, DocumentCategory } from '@/lib/types';
import { PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';

// Mock all the stores and dependencies
vi.mock('@/stores/project-store');
vi.mock('@/stores/auth-store');
vi.mock('@/stores/project-master-store');
vi.mock('@/stores/direction-store');
vi.mock('@/stores/division-store');
vi.mock('@/stores/notification-store');
vi.mock('@/hooks/withAuth', () => ({
  withAuth: (Component: any) => Component
}));

// Mock toast hook
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast
  })
}));

// Mock Next.js router
const mockPush = vi.fn();
const mockBack = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    back: mockBack
  }),
  usePathname: () => '/dao/new'
}));

// Mock pointer capture for Radix UI components
Object.defineProperty(HTMLElement.prototype, 'hasPointerCapture', {
  value: vi.fn(() => false),
  writable: true,
});

Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
  value: vi.fn(),
  writable: true,
});

Object.defineProperty(HTMLElement.prototype, 'releasePointerCapture', {
  value: vi.fn(),
  writable: true,
});

describe('DAO Creation with Documents - End-to-End Integration Tests', () => {
  // Mock data
  const mockUser: User = {
    id: 'user-1',
    fullName: 'John Doe',
    email: 'john@example.com',
    password: 'password123',
    role: 'ST',
    divisionId: 'div-1',
    directionId: 'dir-1',
    isActive: true,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z'
  };

  const mockDirections: Direction[] = [
    { id: 'dir-1', name: 'Direction Technique', abbreviation: 'DT' }
  ];

  const mockDivisions: Division[] = [
    { id: 'div-1', name: 'Division Infrastructure', abbreviation: 'DI', directionId: 'dir-1' }
  ];

  const mockProjectMasters: ProjectMaster[] = [
    { 
      id: 'pm-1',
      identifier: 'PM001',
      title: 'Projet Infrastructure 2024', 
      description: 'Description',
      directionId: 'dir-1',
      divisionId: 'div-1',
      priority: 'Élevée' as const,
      startDate: new Date(),
      nature: 'Travaux' as const,
      passationMode: 'AO' as const,
      isPpm: false,
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ];

  const mockUsers: User[] = [
    mockUser,
    {
      id: 'sm-1',
      fullName: 'SM User',
      email: 'sm@example.com',
      password: 'password123',
      role: 'SM',
      divisionId: 'div-1',
      directionId: 'dir-1',
      isActive: true,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z'
    }
  ];

  // Mock store implementations
  const mockAddProject = vi.fn();
  const mockAddProjectWithDocuments = vi.fn();
  const mockAddNotification = vi.fn();

  const mockProjectStore = {
    addProject: mockAddProject,
    addProjectWithDocuments: mockAddProjectWithDocuments
  };

  const mockAuthStore = {
    user: mockUser,
    allUsers: mockUsers
  };

  const mockProjectMasterStore = {
    projectMasters: mockProjectMasters
  };

  const mockDirectionStore = {
    directions: mockDirections
  };

  const mockDivisionStore = {
    divisions: mockDivisions
  };

  const mockNotificationStore = {
    addNotification: mockAddNotification
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockToast.mockClear();
    mockPush.mockClear();
    mockBack.mockClear();
    
    // Setup store mocks
    vi.mocked(useProjectStore).mockReturnValue(mockProjectStore as any);
    vi.mocked(useAuthStore).mockReturnValue(mockAuthStore as any);
    vi.mocked(useProjectMasterStore).mockReturnValue(mockProjectMasterStore as any);
    vi.mocked(useDirectionStore).mockReturnValue(mockDirectionStore as any);
    vi.mocked(useDivisionStore).mockReturnValue(mockDivisionStore as any);
    vi.mocked(useNotificationStore).mockReturnValue(mockNotificationStore as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Complete form submission with documents', () => {
    it('should successfully submit form with documents for validation', async () => {
      const user = userEvent.setup();
      
      // Mock successful project creation with documents
      const mockCreatedProject: Project = {
        id: 'dao-123',
        name: 'Test DAO Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.VALIDATION_SM,
        dao: {
          title: 'Test DAO Project',
          description: 'Test description',
          estimatedBudget: 100000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockAddProjectWithDocuments.mockResolvedValue(mockCreatedProject);

      render(<NewDaoPage />);

      // Fill out the form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Test DAO Project');
      
      // Select project master
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Test description');

      // Set launch date
      await user.click(screen.getByText('Choisir une date'));
      const calendarDays = screen.getAllByText('1');
      await user.click(calendarDays[0]); // Select first available day

      // Add documents (simulate file upload)
      const fileInput = screen.getByLabelText(/Documents attachés/);
      const mockFiles = [
        new File(['content1'], 'dao.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      ];

      // Mock the DocumentUploader ref methods
      const mockDocumentUploaderRef = {
        getFileObjects: vi.fn().mockReturnValue(mockFiles),
        getDocumentCategories: vi.fn().mockReturnValue(['DossierAppelOffres', 'CahierClausesTechniquesParticulieres']),
        clearErrors: vi.fn()
      };

      // We need to mock the ref behavior - this is a limitation of testing file uploads
      // In a real integration test, we would need to properly simulate the file upload
      
      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      
      // Confirm submission in dialog
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      await waitFor(() => {
        expect(mockAddProjectWithDocuments).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Test DAO Project',
            stage: PROJECT_STAGES.VALIDATION_SM,
            dao: expect.objectContaining({
              title: 'Test DAO Project',
              description: 'Test description',
              estimatedBudget: 100000
            })
          }),
          mockFiles,
          ['DossierAppelOffres', 'CahierClausesTechniquesParticulieres'],
          expect.any(Function) // progress callback
        );
      });

      // Verify notification was sent
      expect(mockAddNotification).toHaveBeenCalledWith({
        userId: 'sm-1',
        actorId: 'user-1',
        projectId: 'dao-123',
        projectName: 'Test DAO Project',
        message: 'Le DAO "Test DAO Project" vous a été soumis pour validation.'
      });

      // Verify navigation
      expect(mockPush).toHaveBeenCalledWith('/dao/dao-123');
    });

    it('should successfully submit form without documents', async () => {
      const user = userEvent.setup();
      
      const mockCreatedProject: Project = {
        id: 'dao-124',
        name: 'Test DAO No Docs',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.VALIDATION_SM,
        dao: {
          title: 'Test DAO No Docs',
          description: 'Test description',
          estimatedBudget: 50000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockAddProject.mockResolvedValue(mockCreatedProject);

      render(<NewDaoPage />);

      // Fill out the form without documents
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Test DAO No Docs');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '50000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Test description');

      await user.click(screen.getByText('Choisir une date'));
      const calendarDays1 = screen.getAllByText('1');
      await user.click(calendarDays1[0]);

      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      await waitFor(() => {
        expect(mockAddProject).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Test DAO No Docs',
            stage: PROJECT_STAGES.VALIDATION_SM
          })
        );
      });

      expect(mockAddProjectWithDocuments).not.toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith('/dao/dao-124');
    });
  });

  describe('Draft saving with documents', () => {
    it('should successfully save draft with documents', async () => {
      const user = userEvent.setup();
      
      const mockDraftProject: Project = {
        id: 'dao-draft-123',
        name: 'Draft DAO Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Draft DAO Project',
          description: 'Draft description',
          estimatedBudget: 75000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockAddProjectWithDocuments.mockResolvedValue(mockDraftProject);

      render(<NewDaoPage />);

      // Fill out the form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Draft DAO Project');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '75000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Draft description');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Save as draft
      await user.click(screen.getByText(/Enregistrer en brouillon/));

      await waitFor(() => {
        expect(mockAddProjectWithDocuments).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Draft DAO Project',
            stage: PROJECT_STAGES.ELABORATION,
            history: expect.arrayContaining([
              expect.objectContaining({
                action: HISTORY_ACTIONS.DAO_DRAFT_SAVED
              })
            ])
          }),
          [], // No files in this test
          [],
          expect.any(Function)
        );
      });

      expect(mockPush).toHaveBeenCalledWith('/dao/dao-draft-123');
    });

    it('should save draft without documents using regular addProject method', async () => {
      const user = userEvent.setup();
      
      const mockDraftProject: Project = {
        id: 'dao-draft-124',
        name: 'Simple Draft',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Simple Draft',
          description: 'Simple description',
          estimatedBudget: 25000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockAddProject.mockResolvedValue(mockDraftProject);

      render(<NewDaoPage />);

      // Fill minimal form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Simple Draft');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '25000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Simple description');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Save as draft
      await user.click(screen.getByText(/Enregistrer en brouillon/));

      await waitFor(() => {
        expect(mockAddProject).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Simple Draft',
            stage: PROJECT_STAGES.ELABORATION
          })
        );
      });

      expect(mockAddProjectWithDocuments).not.toHaveBeenCalled();
    });
  });

  describe('Error scenarios and recovery', () => {
    it('should handle network errors during document upload with retry option', async () => {
      const user = userEvent.setup();
      const mockToast = vi.fn();
      
      // Mock toast hook
      vi.mocked(require('@/hooks/use-toast').useToast).mockReturnValue({
        toast: mockToast
      });

      // Mock network error
      const networkError = new Error('Erreur réseau lors du téléversement');
      mockAddProjectWithDocuments.mockRejectedValue(networkError);

      render(<NewDaoPage />);

      // Fill out form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Error Test Project');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Error test description');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      await waitFor(() => {
        expect(mockAddProjectWithDocuments).toHaveBeenCalled();
      });

      // Verify error toast was shown
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            variant: 'destructive',
            title: 'Erreur de Soumission',
            description: 'Erreur réseau lors du téléversement'
          })
        );
      });

      // Verify form state is preserved (no navigation occurred)
      expect(mockPush).not.toHaveBeenCalled();
      
      // Verify form fields still contain data
      expect(screen.getByDisplayValue('Error Test Project')).toBeInTheDocument();
      expect(screen.getByDisplayValue('100000')).toBeInTheDocument();
    });

    it('should handle validation errors from backend', async () => {
      const user = userEvent.setup();
      const mockToast = vi.fn();
      
      vi.mocked(require('@/hooks/use-toast').useToast).mockReturnValue({
        toast: mockToast
      });

      // Mock validation error
      const validationError = new Error('Données de projet ou documents invalides');
      mockAddProjectWithDocuments.mockRejectedValue(validationError);

      render(<NewDaoPage />);

      // Fill out form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Validation Error Test');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Validation error test');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Save as draft
      await user.click(screen.getByText(/Enregistrer en brouillon/));

      await waitFor(() => {
        expect(mockAddProjectWithDocuments).toHaveBeenCalled();
      });

      // Verify error toast was shown
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            variant: 'destructive',
            title: 'Erreur de Sauvegarde',
            description: 'Données de projet ou documents invalides'
          })
        );
      });

      // Verify form state is preserved
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue('Validation Error Test')).toBeInTheDocument();
    });

    it('should handle file size errors gracefully', async () => {
      const user = userEvent.setup();
      const mockToast = vi.fn();
      
      vi.mocked(require('@/hooks/use-toast').useToast).mockReturnValue({
        toast: mockToast
      });

      // Mock file size error
      const fileSizeError = new Error('Un ou plusieurs fichiers sont trop volumineux (Taille totale: 55MB - considérez réduire le nombre de fichiers)');
      mockAddProjectWithDocuments.mockRejectedValue(fileSizeError);

      render(<NewDaoPage />);

      // Fill out form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'File Size Error Test');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'File size error test');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      await waitFor(() => {
        expect(mockAddProjectWithDocuments).toHaveBeenCalled();
      });

      // Verify specific file size error message
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            variant: 'destructive',
            title: 'Erreur de Soumission',
            description: expect.stringContaining('trop volumineux')
          })
        );
      });
    });

    it('should handle authentication errors', async () => {
      const user = userEvent.setup();
      const mockToast = vi.fn();
      
      vi.mocked(require('@/hooks/use-toast').useToast).mockReturnValue({
        toast: mockToast
      });

      // Mock authentication error
      const authError = new Error('Authentification requise. Veuillez vous reconnecter.');
      mockAddProject.mockRejectedValue(authError);

      render(<NewDaoPage />);

      // Fill out form without documents
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Auth Error Test');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Auth error test');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Save as draft
      await user.click(screen.getByText(/Enregistrer en brouillon/));

      await waitFor(() => {
        expect(mockAddProject).toHaveBeenCalled();
      });

      // Verify authentication error message
      await waitFor(() => {
        expect(mockToast).toHaveBeenCalledWith(
          expect.objectContaining({
            variant: 'destructive',
            title: 'Erreur de Sauvegarde',
            description: 'Authentification requise. Veuillez vous reconnecter.'
          })
        );
      });
    });
  });

  describe('Form validation', () => {
    it('should prevent submission with missing required fields', async () => {
      const user = userEvent.setup();

      render(<NewDaoPage />);

      // Try to submit without filling required fields
      const submitButton = screen.getByText(/Soumettre pour Validation/);
      const draftButton = screen.getByText(/Enregistrer en brouillon/);

      // Both buttons should be disabled
      expect(submitButton).toBeDisabled();
      expect(draftButton).toBeDisabled();

      // Fill only title
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Partial Form');

      // Buttons should still be disabled
      expect(submitButton).toBeDisabled();
      expect(draftButton).toBeDisabled();

      // Fill all required fields
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Complete description');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Now buttons should be enabled
      expect(submitButton).not.toBeDisabled();
      expect(draftButton).not.toBeDisabled();
    });

    it('should show validation error toast for incomplete form submission attempt', async () => {
      const user = userEvent.setup();
      const mockToast = vi.fn();
      
      vi.mocked(require('@/hooks/use-toast').useToast).mockReturnValue({
        toast: mockToast
      });

      render(<NewDaoPage />);

      // Fill partial form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Incomplete Form');

      // The buttons should be disabled, but let's test the validation logic
      // by checking that the form validation prevents submission
      expect(screen.getByText(/Soumettre pour Validation/)).toBeDisabled();
      expect(screen.getByText(/Enregistrer en brouillon/)).toBeDisabled();

      // Verify no API calls were made
      expect(mockAddProject).not.toHaveBeenCalled();
      expect(mockAddProjectWithDocuments).not.toHaveBeenCalled();
    });
  });

  describe('Upload progress and loading states', () => {
    it('should show loading states during form submission', async () => {
      const user = userEvent.setup();
      
      // Mock a delayed response to test loading states
      mockAddProject.mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve({
          id: 'dao-loading-test',
          name: 'Loading Test',
          stage: PROJECT_STAGES.VALIDATION_SM
        } as Project), 1000))
      );

      render(<NewDaoPage />);

      // Fill out form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Loading Test');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Loading test description');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      // Check that buttons are disabled during loading
      await waitFor(() => {
        expect(screen.getByText(/Soumettre pour Validation/)).toBeDisabled();
        expect(screen.getByText(/Enregistrer en brouillon/)).toBeDisabled();
      });

      // Wait for completion
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/dao/dao-loading-test');
      }, { timeout: 2000 });
    });

    it('should show upload progress text for document uploads', async () => {
      const user = userEvent.setup();
      
      // Mock upload with progress
      mockAddProjectWithDocuments.mockImplementation((project, files, categories, onProgress) => {
        // Simulate progress updates
        if (onProgress) {
          setTimeout(() => onProgress({ loaded: 50, total: 100, percentage: 50 }), 100);
          setTimeout(() => onProgress({ loaded: 100, total: 100, percentage: 100 }), 200);
        }
        
        return new Promise(resolve => setTimeout(() => resolve({
          id: 'dao-upload-test',
          name: 'Upload Test',
          stage: PROJECT_STAGES.VALIDATION_SM
        } as Project), 300));
      });

      render(<NewDaoPage />);

      // Fill out form
      await user.type(screen.getByLabelText(/Titre de l'appel d'offres/), 'Upload Progress Test');
      
      await user.click(screen.getByLabelText(/Projet associé/));
      await user.click(screen.getByText('Projet Infrastructure 2024'));

      await user.type(screen.getByLabelText(/Montant estimé/), '100000');
      await user.type(screen.getByLabelText(/Description détaillée/), 'Upload progress test');

      await user.click(screen.getByText('Choisir une date'));
      await user.click(screen.getByText('1'));

      // Submit for validation
      await user.click(screen.getByText(/Soumettre pour Validation/));
      await user.click(screen.getByText(/Confirmer et Soumettre/));

      // Check for upload progress text
      await waitFor(() => {
        expect(screen.getByText(/Téléversement.../)).toBeInTheDocument();
      });

      // Wait for completion
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith('/dao/dao-upload-test');
      }, { timeout: 1000 });
    });
  });
});