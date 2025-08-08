import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { getProjectsAdminSummary } from '@/lib/data';
import type { ProjectAdminSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';

// Mock the data fetching function
vi.mock('@/lib/data', () => ({
  getProjectsAdminSummary: vi.fn(),
  getProjects: vi.fn()
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({ token: 'mock-token' }))
  }
}));

// Mock the API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: vi.fn(() => 'http://localhost:3000/api')
}));

const mockGetProjectsAdminSummary = vi.mocked(getProjectsAdminSummary);

describe('Project Store Admin Summary Methods', () => {
  const mockProjectAdminSummary: ProjectAdminSummary = {
    id: 'proj-123',
    name: 'Test DAO Project',
    initiatorId: 'user-456',
    initiatorName: 'John Doe',
    divisionId: 'div-789',
    directionId: 'dir-101',
    stage: 'ELABORATION' as ProjectStage,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-02'),
    dao: {
      reference: 'DAO-2024-001',
      estimatedBudget: 100000,
      expectedLaunchDate: new Date('2024-06-01'),
      documentsCount: 5
    },
    awardedBid: {
      id: 'bid-789',
      companyName: 'Test Company'
    },
    execution: {
      status: 'En cours'
    },
    projectMasterId: 'pm-456'
  };

  const mockProjectAdminSummaryArray: ProjectAdminSummary[] = [
    mockProjectAdminSummary,
    {
      ...mockProjectAdminSummary,
      id: 'proj-456',
      name: 'Another DAO Project',
      dao: {
        estimatedBudget: 200000,
        documentsCount: 3
      }
    }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset store state before each test
    useProjectStore.setState({
      adminSummaryProjects: [],
      _adminSummaryHydrated: false,
      _adminSummaryLoading: false,
      _adminSummaryError: null
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('fetchAdminSummary', () => {
    it('should fetch admin summary data successfully', async () => {
      mockGetProjectsAdminSummary.mockResolvedValue(mockProjectAdminSummaryArray);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore.adminSummaryProjects).toEqual(mockProjectAdminSummaryArray);
      expect(updatedStore._adminSummaryHydrated).toBe(true);
      expect(updatedStore._adminSummaryLoading).toBe(false);
      expect(updatedStore._adminSummaryError).toBe(null);
    });

    it('should not fetch if already hydrated', async () => {
      // Set store as already hydrated
      useProjectStore.setState({
        _adminSummaryHydrated: true,
        adminSummaryProjects: mockProjectAdminSummaryArray
      });

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      expect(mockGetProjectsAdminSummary).not.toHaveBeenCalled();
    });

    it('should set loading state during fetch', async () => {
      let resolvePromise: (value: ProjectAdminSummary[]) => void;
      const promise = new Promise<ProjectAdminSummary[]>((resolve) => {
        resolvePromise = resolve;
      });
      mockGetProjectsAdminSummary.mockReturnValue(promise);

      const store = useProjectStore.getState();
      const fetchPromise = store.fetchAdminSummary();

      // Check loading state is set
      const loadingStore = useProjectStore.getState();
      expect(loadingStore._adminSummaryLoading).toBe(true);
      expect(loadingStore._adminSummaryError).toBe(null);

      // Resolve the promise
      resolvePromise!(mockProjectAdminSummaryArray);
      await fetchPromise;

      // Check final state
      const finalStore = useProjectStore.getState();
      expect(finalStore._adminSummaryLoading).toBe(false);
      expect(finalStore._adminSummaryHydrated).toBe(true);
    });

    it('should handle empty array response', async () => {
      mockGetProjectsAdminSummary.mockResolvedValue([]);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore.adminSummaryProjects).toEqual([]);
      expect(updatedStore._adminSummaryHydrated).toBe(true);
      expect(updatedStore._adminSummaryLoading).toBe(false);
      expect(updatedStore._adminSummaryError).toBe(null);
    });

    it('should handle network errors with appropriate error message', async () => {
      const networkError = new Error('fetch failed');
      mockGetProjectsAdminSummary.mockRejectedValue(networkError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryLoading).toBe(false);
      expect(updatedStore._adminSummaryError).toBe('Impossible de se connecter au serveur. Vérifiez votre connexion internet.');
      expect(updatedStore._adminSummaryHydrated).toBe(false);
    });

    it('should handle 401 unauthorized errors', async () => {
      const authError = new Error('401 Unauthorized');
      mockGetProjectsAdminSummary.mockRejectedValue(authError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Votre session a expiré. Veuillez vous reconnecter.');
    });

    it('should handle 403 forbidden errors', async () => {
      const forbiddenError = new Error('403 Forbidden');
      mockGetProjectsAdminSummary.mockRejectedValue(forbiddenError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Vous n\'avez pas les permissions nécessaires pour accéder à ces données.');
    });

    it('should handle 404 not found errors', async () => {
      const notFoundError = new Error('404 Not Found');
      mockGetProjectsAdminSummary.mockRejectedValue(notFoundError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Le service demandé n\'est pas disponible.');
    });

    it('should handle 500 server errors', async () => {
      const serverError = new Error('500 Internal Server Error');
      mockGetProjectsAdminSummary.mockRejectedValue(serverError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Une erreur serveur est survenue. Veuillez réessayer plus tard.');
    });

    it('should handle invalid data format errors', async () => {
      // Mock invalid data that fails type guard
      const invalidData = [{ invalid: 'data' }] as any;
      mockGetProjectsAdminSummary.mockResolvedValue(invalidData);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Invalid data format at index 0 - data does not match ProjectAdminSummary interface');
      expect(updatedStore._adminSummaryLoading).toBe(false);
      expect(updatedStore._adminSummaryHydrated).toBe(false);
    });

    it('should handle generic errors with custom message', async () => {
      const customError = new Error('Custom error message');
      mockGetProjectsAdminSummary.mockRejectedValue(customError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Custom error message');
    });

    it('should handle non-Error objects', async () => {
      mockGetProjectsAdminSummary.mockRejectedValue('String error');

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryError).toBe('Une erreur inattendue est survenue');
    });

    it('should log errors to console', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const testError = new Error('Test error');
      mockGetProjectsAdminSummary.mockRejectedValue(testError);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      expect(consoleSpy).toHaveBeenCalledWith('Error in fetchAdminSummary:', testError);
      
      consoleSpy.mockRestore();
    });
  });

  describe('initial state', () => {
    it('should have correct initial state for admin summary', () => {
      const store = useProjectStore.getState();
      
      expect(store.adminSummaryProjects).toEqual([]);
      expect(store._adminSummaryHydrated).toBe(false);
      expect(store._adminSummaryLoading).toBe(false);
      expect(store._adminSummaryError).toBe(null);
    });
  });

  describe('reset functionality', () => {
    it('should reset admin summary state when reset is called', () => {
      // Set some state
      useProjectStore.setState({
        adminSummaryProjects: mockProjectAdminSummaryArray,
        _adminSummaryHydrated: true,
        _adminSummaryLoading: false,
        _adminSummaryError: 'Some error'
      });

      const store = useProjectStore.getState();
      store.reset();

      const resetStore = useProjectStore.getState();
      expect(resetStore.adminSummaryProjects).toEqual([]);
      expect(resetStore._adminSummaryHydrated).toBe(false);
      expect(resetStore._adminSummaryLoading).toBe(false);
      expect(resetStore._adminSummaryError).toBe(null);
    });
  });
});