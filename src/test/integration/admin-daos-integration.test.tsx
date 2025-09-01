import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
// import AdminDaosPage from '@/app/dashboard/admin/daos/page'; // File doesn't exist
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { getProjectsAdminSummary } from '@/lib/data';
import type { ProjectAdminSummary } from '@/models/project';
import type { ProjectStage, User, Direction, Division, ProjectMaster } from '@/lib/types';

// Mock all the stores and data functions
vi.mock('@/stores/project-store');
vi.mock('@/stores/auth-store');
vi.mock('@/stores/project-master-store');
vi.mock('@/stores/direction-store');
vi.mock('@/stores/division-store');
vi.mock('@/lib/data');
vi.mock('@/hooks/withAuth', () => ({
  withAuth: (Component: any) => Component
}));
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn()
  })
}));

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn()
  }),
  usePathname: () => '/dashboard/admin/daos'
}));

// Mock TransitionLink component
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ children, href, className }: any) => (
    <a href={href} className={className}>{children}</a>
  )
}));

const mockGetProjectsAdminSummary = vi.mocked(getProjectsAdminSummary);

describe('Admin DAOs Page Integration Tests', () => {
  // Mock data
  const mockUsers: User[] = [
    {
      id: 'user-1',
      fullName: 'John Doe',
      email: 'john@example.com',
      password: 'password123',
      role: 'SM', // Changed from 'Chef de Division'
      divisionId: 'div-1',
      directionId: 'dir-1',
      isActive: true,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z'
    },
    {
      id: 'user-2',
      fullName: 'Jane Smith',
      email: 'jane@example.com',
      password: 'password123',
      role: 'Admin', // Changed from 'Directeur'
      divisionId: 'div-2',
      directionId: 'dir-2',
      isActive: true,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z'
    }
  ];

  const mockDirections: Direction[] = [
    { id: 'dir-1', name: 'Direction Technique', abbreviation: 'DT' },
    { id: 'dir-2', name: 'Direction Administrative', abbreviation: 'DA' }
  ];

  const mockDivisions: Division[] = [
    { id: 'div-1', name: 'Division Infrastructure', abbreviation: 'DI', directionId: 'dir-1' },
    { id: 'div-2', name: 'Division Ressources', abbreviation: 'DR', directionId: 'dir-2' }
  ];

  const mockProjectMasters: ProjectMaster[] = [
    { id: 'pm-1', identifier: 'PM001', title: 'Projet Infrastructure 2024', description: 'Description', directionId: 'dir-1', divisionId: 'div-1', priority: 'Élevée' as const, startDate: new Date(), nature: 'Travaux' as const, passationMode: 'AO' as const, isPpm: false, createdAt: new Date(), updatedAt: new Date() },
    { id: 'pm-2', identifier: 'PM002', title: 'Projet Modernisation', description: 'Description', directionId: 'dir-2', divisionId: 'div-2', priority: 'Moyenne' as const, startDate: new Date(), nature: 'Services' as const, passationMode: 'BC' as const, isPpm: true, createdAt: new Date(), updatedAt: new Date() }
  ];

  const mockAdminSummaryProjects: ProjectAdminSummary[] = [
    {
      id: 'proj-1',
      name: 'DAO Infrastructure Réseau',
      initiatorId: 'user-1',
      initiatorName: 'John Doe',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'ELABORATION' as ProjectStage,
      createdAt: new Date('2024-01-15'),
      updatedAt: new Date('2024-01-20'),
      dao: {
        reference: 'DAO-2024-001',
        estimatedBudget: 250000,
        expectedLaunchDate: new Date('2024-06-01'),
        documentsCount: 5
      },
      awardedBid: {
        id: 'bid-1',
        companyName: 'TechCorp SA'
      },
      execution: {
        status: 'En cours'
      },
      projectMasterId: 'pm-1'
    },
    {
      id: 'proj-2',
      name: 'DAO Modernisation Bureaux',
      initiatorId: 'user-2',
      initiatorName: 'Jane Smith',
      divisionId: 'div-2',
      directionId: 'dir-2',
      stage: 'VALIDATION' as ProjectStage,
      createdAt: new Date('2024-02-01'),
      updatedAt: new Date('2024-02-05'),
      dao: {
        reference: 'DAO-2024-002',
        estimatedBudget: 150000,
        expectedLaunchDate: new Date('2024-07-15'),
        documentsCount: 3
      },
      projectMasterId: 'pm-2'
    },
    {
      id: 'proj-3',
      name: 'DAO Maintenance Équipements',
      initiatorId: 'user-1',
      initiatorName: 'John Doe',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'PUBLICATION' as ProjectStage,
      createdAt: new Date('2024-01-10'),
      updatedAt: new Date('2024-01-25'),
      dao: {
        estimatedBudget: 75000,
        documentsCount: 2
      }
    }
  ];

  // Mock store implementations
  const mockProjectStore = {
    adminSummaryProjects: mockAdminSummaryProjects,
    fetchAdminSummary: vi.fn(),
    _adminSummaryLoading: false,
    _adminSummaryError: null,
    _adminSummaryHydrated: true
  };

  const mockAuthStore = {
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

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Setup store mocks
    vi.mocked(useProjectStore).mockReturnValue(mockProjectStore as any);
    vi.mocked(useAuthStore).mockReturnValue(mockAuthStore as any);
    vi.mocked(useProjectMasterStore).mockReturnValue(mockProjectMasterStore as any);
    vi.mocked(useDirectionStore).mockReturnValue(mockDirectionStore as any);
    vi.mocked(useDivisionStore).mockReturnValue(mockDivisionStore as any);
    
    mockGetProjectsAdminSummary.mockResolvedValue(mockAdminSummaryProjects);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Admin DAOs page functionality with optimized data', () => {
    it('should render admin DAOs page with optimized data structure', async () => {
      render(<AdminDaosPage />);

      // Check page title and description
      expect(screen.getByText('Supervision des DAOs (3)')).toBeInTheDocument();
      expect(screen.getByText('Vue d\'ensemble de tous les appels d\'offres. Utilisez les filtres pour affiner votre recherche.')).toBeInTheDocument();

      // Check that fetchAdminSummary was called
      expect(mockProjectStore.fetchAdminSummary).toHaveBeenCalled();

      // Check table headers
      expect(screen.getByText('Référence')).toBeInTheDocument();
      expect(screen.getByText('Titre du DAO')).toBeInTheDocument();
      expect(screen.getByText('Projet')).toBeInTheDocument();
      expect(screen.getByText('Initiateur')).toBeInTheDocument();
      expect(screen.getByText('Direction / Division')).toBeInTheDocument();
      expect(screen.getByText('Date Lancement')).toBeInTheDocument();
      expect(screen.getByText('Étape Actuelle')).toBeInTheDocument();
      expect(screen.getByText('Attributaire')).toBeInTheDocument();
      expect(screen.getByText('Statut Exécution')).toBeInTheDocument();
      expect(screen.getByText('Documents')).toBeInTheDocument();
      expect(screen.getByText('Budget (MAD)')).toBeInTheDocument();
    });

    it('should display project data using ProjectAdminSummary structure', async () => {
      render(<AdminDaosPage />);

      // Check first project data
      expect(screen.getByText('DAO-2024-001')).toBeInTheDocument();
      expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('TechCorp SA')).toBeInTheDocument();
      expect(screen.getByText('En cours')).toBeInTheDocument();
      expect(screen.getByText('250 000')).toBeInTheDocument();

      // Check second project data
      expect(screen.getByText('DAO-2024-002')).toBeInTheDocument();
      expect(screen.getByText('DAO Modernisation Bureaux')).toBeInTheDocument();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
      expect(screen.getByText('150 000')).toBeInTheDocument();

      // Check third project data (no reference, no awarded bid, no execution)
      expect(screen.getByText('DAO Maintenance Équipements')).toBeInTheDocument();
      expect(screen.getByText('75 000')).toBeInTheDocument();
    });

    it('should display documents count instead of full documents array', async () => {
      render(<AdminDaosPage />);

      // Check documents count display
      const documentCells = screen.getAllByText(/\d+/);
      const documentCountCells = documentCells.filter(cell => 
        cell.textContent === '5' || cell.textContent === '3' || cell.textContent === '2'
      );
      
      expect(documentCountCells.length).toBeGreaterThan(0);
    });

    it('should display direction and division abbreviations', async () => {
      render(<AdminDaosPage />);

      // Check direction/division display format
      expect(screen.getByText('DT > DI')).toBeInTheDocument();
      expect(screen.getByText('DA > DR')).toBeInTheDocument();
    });
  });

  describe('Filtering functionality with optimized data', () => {
    it('should filter by search term across project name, DAO reference, and initiator name', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      const searchInput = screen.getByPlaceholderText('Titre, référence...');

      // Test filtering by project name
      await user.type(searchInput, 'Infrastructure');
      await waitFor(() => {
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
      });

      // Clear and test filtering by DAO reference
      await user.clear(searchInput);
      await user.type(searchInput, 'DAO-2024-002');
      await waitFor(() => {
        expect(screen.getByText('DAO Modernisation Bureaux')).toBeInTheDocument();
        expect(screen.queryByText('DAO Infrastructure Réseau')).not.toBeInTheDocument();
      });

      // Clear and test filtering by initiator name
      await user.clear(searchInput);
      await user.type(searchInput, 'Jane');
      await waitFor(() => {
        expect(screen.getByText('DAO Modernisation Bureaux')).toBeInTheDocument();
        expect(screen.queryByText('DAO Infrastructure Réseau')).not.toBeInTheDocument();
      });
    });

    it('should filter by direction using optimized data structure', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      const directionSelect = screen.getByLabelText('Direction');
      
      // Filter by Direction Technique
      await user.click(directionSelect);
      const directionOption = screen.getByText('Direction Technique');
      await user.click(directionOption);

      await waitFor(() => {
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.getByText('DAO Maintenance Équipements')).toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
      });
    });

    it('should filter by stage using optimized data structure', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      const stageSelect = screen.getByLabelText('Étape');
      
      // Filter by ELABORATION stage
      await user.click(stageSelect);
      const stageOption = screen.getByText('Élaboration');
      await user.click(stageOption);

      await waitFor(() => {
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
        expect(screen.queryByText('DAO Maintenance Équipements')).not.toBeInTheDocument();
      });
    });

    it('should filter by project master using optimized data structure', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      const projectMasterSelect = screen.getByLabelText('Projet');
      
      // Filter by specific project master
      await user.click(projectMasterSelect);
      const projectMasterOption = screen.getByText('Projet Infrastructure 2024');
      await user.click(projectMasterOption);

      await waitFor(() => {
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
        expect(screen.queryByText('DAO Maintenance Équipements')).not.toBeInTheDocument();
      });

      // Test filtering by "none" (no project master)
      await user.click(projectMasterSelect);
      const noneOption = screen.getByText('Aucun');
      await user.click(noneOption);

      await waitFor(() => {
        expect(screen.getByText('DAO Maintenance Équipements')).toBeInTheDocument();
        expect(screen.queryByText('DAO Infrastructure Réseau')).not.toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
      });
    });

    it('should combine multiple filters correctly', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      // Apply search filter
      const searchInput = screen.getByPlaceholderText('Titre, référence...');
      await user.type(searchInput, 'DAO');

      // Apply direction filter
      const directionSelect = screen.getByLabelText('Direction');
      await user.click(directionSelect);
      const directionOption = screen.getByText('Direction Technique');
      await user.click(directionOption);

      // Apply stage filter
      const stageSelect = screen.getByLabelText('Étape');
      await user.click(stageSelect);
      const stageOption = screen.getByText('Élaboration');
      await user.click(stageOption);

      await waitFor(() => {
        // Should only show projects that match all filters
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
        expect(screen.queryByText('DAO Maintenance Équipements')).not.toBeInTheDocument();
      });
    });

    it('should clear filters and show all projects', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      // Apply a filter first
      const searchInput = screen.getByPlaceholderText('Titre, référence...');
      await user.type(searchInput, 'Infrastructure');

      await waitFor(() => {
        expect(screen.queryByText('DAO Modernisation Bureaux')).not.toBeInTheDocument();
      });

      // Clear the filter
      await user.clear(searchInput);

      await waitFor(() => {
        // All projects should be visible again
        expect(screen.getByText('DAO Infrastructure Réseau')).toBeInTheDocument();
        expect(screen.getByText('DAO Modernisation Bureaux')).toBeInTheDocument();
        expect(screen.getByText('DAO Maintenance Équipements')).toBeInTheDocument();
      });
    });
  });

  describe('Error handling scenarios', () => {
    it('should display error message when data fetching fails', async () => {
      const errorStore = {
        ...mockProjectStore,
        _adminSummaryError: 'Impossible de se connecter au serveur. Vérifiez votre connexion internet.',
        _adminSummaryLoading: false,
        _adminSummaryHydrated: false
      };

      vi.mocked(useProjectStore).mockReturnValue(errorStore as any);

      render(<AdminDaosPage />);

      expect(screen.getByText('Erreur de chargement')).toBeInTheDocument();
      expect(screen.getByText('Impossible de se connecter au serveur. Vérifiez votre connexion internet.')).toBeInTheDocument();
      expect(screen.getByText('Réessayer')).toBeInTheDocument();
    });

    it('should handle retry functionality', async () => {
      const user = userEvent.setup();
      const errorStore = {
        ...mockProjectStore,
        _adminSummaryError: 'Network error',
        _adminSummaryLoading: false,
        _adminSummaryHydrated: false
      };

      vi.mocked(useProjectStore).mockReturnValue(errorStore as any);

      render(<AdminDaosPage />);

      const retryButton = screen.getByText('Réessayer');
      await user.click(retryButton);

      expect(mockProjectStore.fetchAdminSummary).toHaveBeenCalled();
    });

    it('should display loading state during data fetching', async () => {
      const loadingStore = {
        ...mockProjectStore,
        adminSummaryProjects: [],
        _adminSummaryLoading: true,
        _adminSummaryError: null,
        _adminSummaryHydrated: false
      };

      vi.mocked(useProjectStore).mockReturnValue(loadingStore as any);

      render(<AdminDaosPage />);

      expect(screen.getByText('Chargement des données...')).toBeInTheDocument();
      // Check for skeleton loading elements
      expect(screen.getAllByTestId('skeleton')).toBeTruthy();
    });

    it('should display empty state when no data is available', async () => {
      const emptyStore = {
        ...mockProjectStore,
        adminSummaryProjects: [],
        _adminSummaryLoading: false,
        _adminSummaryError: null,
        _adminSummaryHydrated: true
      };

      vi.mocked(useProjectStore).mockReturnValue(emptyStore as any);

      render(<AdminDaosPage />);

      expect(screen.getByText('Aucun DAO disponible')).toBeInTheDocument();
      expect(screen.getByText('Il n\'y a actuellement aucun appel d\'offres à afficher. Les DAOs apparaîtront ici une fois qu\'ils seront créés.')).toBeInTheDocument();
    });

    it('should display empty filter results message', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      // Apply a filter that returns no results
      const searchInput = screen.getByPlaceholderText('Titre, référence...');
      await user.type(searchInput, 'NonExistentProject');

      await waitFor(() => {
        expect(screen.getByText('Aucun DAO ne correspond aux filtres actuels.')).toBeInTheDocument();
        expect(screen.getByText('Essayez de modifier vos critères de recherche.')).toBeInTheDocument();
      });
    });
  });

  describe('Refresh functionality', () => {
    it('should handle manual refresh', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      const refreshButton = screen.getByText('Actualiser');
      await user.click(refreshButton);

      expect(mockProjectStore.fetchAdminSummary).toHaveBeenCalled();
    });

    it('should show loading indicator during refresh', async () => {
      const user = userEvent.setup();
      const refreshingStore = {
        ...mockProjectStore,
        _adminSummaryLoading: true
      };

      vi.mocked(useProjectStore).mockReturnValue(refreshingStore as any);

      render(<AdminDaosPage />);

      // Check for spinning refresh icon
      const refreshButton = screen.getByText('Actualiser');
      expect(refreshButton).toBeDisabled();
    });
  });

  describe('Data display accuracy', () => {
    it('should display formatted dates correctly', async () => {
      render(<AdminDaosPage />);

      // Check date formatting (French locale)
      expect(screen.getByText('01/06/2024')).toBeInTheDocument();
      expect(screen.getByText('15/07/2024')).toBeInTheDocument();
    });

    it('should display formatted budget amounts correctly', async () => {
      render(<AdminDaosPage />);

      // Check budget formatting with French locale
      expect(screen.getByText('250 000')).toBeInTheDocument();
      expect(screen.getByText('150 000')).toBeInTheDocument();
      expect(screen.getByText('75 000')).toBeInTheDocument();
    });

    it('should handle missing optional fields gracefully', async () => {
      render(<AdminDaosPage />);

      // Check that missing fields show "-"
      const dashElements = screen.getAllByText('-');
      expect(dashElements.length).toBeGreaterThan(0);
    });

    it('should display project count in header correctly', async () => {
      render(<AdminDaosPage />);

      expect(screen.getByText('Supervision des DAOs (3)')).toBeInTheDocument();
    });

    it('should update project count when filters are applied', async () => {
      const user = userEvent.setup();
      render(<AdminDaosPage />);

      // Apply filter that should show only 1 project
      const searchInput = screen.getByPlaceholderText('Titre, référence...');
      await user.type(searchInput, 'Infrastructure');

      await waitFor(() => {
        expect(screen.getByText('Supervision des DAOs (1)')).toBeInTheDocument();
      });
    });
  });
});