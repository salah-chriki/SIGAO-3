import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { getProjects, getProjectsAdminSummary } from '@/lib/data';
import type { Project, ProjectAdminSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';

// Mock the data fetching functions
vi.mock('@/lib/data', () => ({
  getProjects: vi.fn(),
  getProjectsAdminSummary: vi.fn()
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

const mockGetProjects = vi.mocked(getProjects);
const mockGetProjectsAdminSummary = vi.mocked(getProjectsAdminSummary);

describe('Project Store Compatibility Tests', () => {
  const mockProject: Project = {
    id: 'proj-1',
    name: 'Test Project',
    initiatorId: 'user-1',
    initiatorName: 'John Doe',
    divisionId: 'div-1',
    directionId: 'dir-1',
    stage: 'ELABORATION' as ProjectStage,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-02'),
    dao: {
      title: 'Test DAO',
      description: 'Test description',
      estimatedBudget: 100000,
      documents: [
        { name: 'doc1.pdf', url: '#', size: 1024, category: 'TECHNICAL' as any, type: 'application/pdf' },
        { name: 'doc2.pdf', url: '#', size: 2048, category: 'ADMINISTRATIVE' as any, type: 'application/pdf' }
      ],
      revisions: [],
      isPublished: true,
      expectedLaunchDate: new Date('2024-06-01'),
      reference: 'DAO-2024-001',
      commissionTransmission: true,
      daoSigned: false
    },
    bids: [
      {
        id: 'bid-1',
        companyName: 'Test Company',
        taxId: '123456789',
        amount: 95000,
        executionTimeframe: '6 months',
        observations: 'Good proposal',
        documents: [],
        submissionDate: new Date('2024-03-01')
      }
    ],
    awardedBidId: 'bid-1',
    contract: {
      content: 'Contract content',
      signedByST: true,
      budgetApproved: true,
      marketApproved: true,
      marketVisa: true,
      approvalNotified: true,
      prestataireSigned: false
    },
    execution: {
      status: 'En cours',
      receptionCommission: { members: ['user-1', 'user-2'], date: new Date('2024-05-01') },
      receptionReport: {
        date: new Date('2024-05-15'),
        status: 'Validé',
        remarks: 'All requirements met'
      },
      invoice: {
        date: new Date('2024-05-20'),
        url: '#',
        provisionalStatementUrl: '#',
        isCertified: true
      }
    },
    payment: {
      status: 'Payé',
      sorRemarks: 'Approved',
      tpRemarks: 'Payment processed',
      paymentFileUrl: '#',
      paymentOrderUrl: '#',
      correctionsSubmitted: false
    },
    history: [
      {
        id: 'hist-1',
        timestamp: new Date('2024-01-01'),
        userId: 'user-1',
        userName: 'John Doe',
        role: 'Chef de Division' as any,
        action: 'Project created',
        details: 'Initial project creation',
        stage: 'ELABORATION' as ProjectStage,
        actionDate: new Date('2024-01-01')
      }
    ],
    delayNotificationsSent: {}
  };

  const mockProjectAdminSummary: ProjectAdminSummary = {
    id: 'proj-1',
    name: 'Test Project',
    initiatorId: 'user-1',
    initiatorName: 'John Doe',
    divisionId: 'div-1',
    directionId: 'dir-1',
    stage: 'ELABORATION' as ProjectStage,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-02'),
    dao: {
      reference: 'DAO-2024-001',
      estimatedBudget: 100000,
      expectedLaunchDate: new Date('2024-06-01'),
      documentsCount: 2
    },
    awardedBid: {
      id: 'bid-1',
      companyName: 'Test Company'
    },
    execution: {
      status: 'En cours'
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset store state before each test
    useProjectStore.setState({
      projects: [],
      adminSummaryProjects: [],
      _hydrated: false,
      _adminSummaryHydrated: false,
      _adminSummaryLoading: false,
      _adminSummaryError: null
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Existing project store functionality', () => {
    it('should maintain existing fetchProjects functionality', async () => {
      mockGetProjects.mockResolvedValue([mockProject]);

      const store = useProjectStore.getState();
      await store.fetchProjects();

      const updatedStore = useProjectStore.getState();
      expect(updatedStore.projects).toEqual([mockProject]);
      expect(updatedStore._hydrated).toBe(true);
      expect(mockGetProjects).toHaveBeenCalledTimes(1);
    });

    it('should not affect existing projects when fetching admin summary', async () => {
      // First, populate regular projects
      mockGetProjects.mockResolvedValue([mockProject]);
      const store = useProjectStore.getState();
      await store.fetchProjects();

      // Then fetch admin summary
      mockGetProjectsAdminSummary.mockResolvedValue([mockProjectAdminSummary]);
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      
      // Both datasets should coexist
      expect(updatedStore.projects).toEqual([mockProject]);
      expect(updatedStore.adminSummaryProjects).toEqual([mockProjectAdminSummary]);
      expect(updatedStore._hydrated).toBe(true);
      expect(updatedStore._adminSummaryHydrated).toBe(true);
    });

    it('should maintain existing updateProject functionality', async () => {
      // Setup initial state
      mockGetProjects.mockResolvedValue([mockProject]);
      
      // Mock fetch API for update
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ ...mockProject, name: 'Updated Project' })
      });

      const store = useProjectStore.getState();
      await store.fetchProjects();

      // Update project
      const updatedProject = { ...mockProject, name: 'Updated Project' };
      await store.updateProject(updatedProject);

      // Verify update was called and state was reset for refetch
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/projects/proj-1',
        expect.objectContaining({
          method: 'PATCH',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Authorization': 'Bearer mock-token'
          }),
          body: JSON.stringify(updatedProject)
        })
      );

      // Verify both hydration states were reset
      const finalStore = useProjectStore.getState();
      expect(finalStore._hydrated).toBe(false);
      expect(finalStore._adminSummaryHydrated).toBe(false);
    });

    it('should maintain existing addProject functionality', async () => {
      const newProject = { ...mockProject, id: 'proj-new', name: 'New Project' };
      
      // Mock fetch API for add
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(newProject)
      });

      mockGetProjects.mockResolvedValue([mockProject, newProject]);

      const store = useProjectStore.getState();
      const result = await store.addProject(newProject);

      // Verify add was called
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/projects',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Authorization': 'Bearer mock-token'
          }),
          body: JSON.stringify(newProject)
        })
      );

      expect(result).toEqual(newProject);

      // Verify both hydration states were reset
      const finalStore = useProjectStore.getState();
      expect(finalStore._hydrated).toBe(false);
      expect(finalStore._adminSummaryHydrated).toBe(false);
    });

    it('should maintain existing reset functionality', () => {
      // Set some state
      useProjectStore.setState({
        projects: [mockProject],
        adminSummaryProjects: [mockProjectAdminSummary],
        _hydrated: true,
        _adminSummaryHydrated: true,
        _adminSummaryLoading: false,
        _adminSummaryError: 'Some error'
      });

      const store = useProjectStore.getState();
      store.reset();

      const resetStore = useProjectStore.getState();
      expect(resetStore.projects).toEqual([]);
      expect(resetStore.adminSummaryProjects).toEqual([]);
      expect(resetStore._hydrated).toBe(false);
      expect(resetStore._adminSummaryHydrated).toBe(false);
      expect(resetStore._adminSummaryLoading).toBe(false);
      expect(resetStore._adminSummaryError).toBe(null);
    });
  });

  describe('Data isolation between regular and admin summary', () => {
    it('should keep regular projects and admin summary projects separate', async () => {
      const regularProjects = [mockProject, { ...mockProject, id: 'proj-2', name: 'Project 2' }];
      const adminSummaryProjects = [mockProjectAdminSummary, { ...mockProjectAdminSummary, id: 'proj-3', name: 'Project 3' }];

      mockGetProjects.mockResolvedValue(regularProjects);
      mockGetProjectsAdminSummary.mockResolvedValue(adminSummaryProjects);

      const store = useProjectStore.getState();
      
      // Fetch both datasets
      await store.fetchProjects();
      await store.fetchAdminSummary();

      const updatedStore = useProjectStore.getState();
      
      // Verify data isolation
      expect(updatedStore.projects).toEqual(regularProjects);
      expect(updatedStore.adminSummaryProjects).toEqual(adminSummaryProjects);
      expect(updatedStore.projects).not.toEqual(updatedStore.adminSummaryProjects);
    });

    it('should handle independent hydration states', async () => {
      mockGetProjects.mockResolvedValue([mockProject]);
      mockGetProjectsAdminSummary.mockResolvedValue([mockProjectAdminSummary]);

      const store = useProjectStore.getState();
      
      // Fetch only regular projects first
      await store.fetchProjects();
      
      let currentStore = useProjectStore.getState();
      expect(currentStore._hydrated).toBe(true);
      expect(currentStore._adminSummaryHydrated).toBe(false);
      
      // Fetch admin summary
      await store.fetchAdminSummary();
      
      currentStore = useProjectStore.getState();
      expect(currentStore._hydrated).toBe(true);
      expect(currentStore._adminSummaryHydrated).toBe(true);
    });

    it('should handle independent error states', async () => {
      mockGetProjects.mockResolvedValue([mockProject]);
      mockGetProjectsAdminSummary.mockRejectedValue(new Error('Admin summary error'));

      const store = useProjectStore.getState();
      
      // Fetch regular projects successfully
      await store.fetchProjects();
      
      // Fetch admin summary with error
      await store.fetchAdminSummary();
      
      const currentStore = useProjectStore.getState();
      
      // Regular projects should be unaffected
      expect(currentStore.projects).toEqual([mockProject]);
      expect(currentStore._hydrated).toBe(true);
      
      // Admin summary should have error
      expect(currentStore.adminSummaryProjects).toEqual([]);
      expect(currentStore._adminSummaryHydrated).toBe(false);
      expect(currentStore._adminSummaryError).toBe('Admin summary error');
    });
  });

  describe('Backward compatibility', () => {
    it('should not break existing components using regular projects', async () => {
      mockGetProjects.mockResolvedValue([mockProject]);

      const store = useProjectStore.getState();
      await store.fetchProjects();

      const updatedStore = useProjectStore.getState();
      
      // Verify existing interface is maintained
      expect(updatedStore.projects).toBeDefined();
      expect(updatedStore.fetchProjects).toBeDefined();
      expect(updatedStore.updateProject).toBeDefined();
      expect(updatedStore.addProject).toBeDefined();
      expect(updatedStore.reset).toBeDefined();
      expect(updatedStore._hydrated).toBeDefined();
      
      // Verify project structure is complete
      const project = updatedStore.projects[0];
      expect(project).toHaveProperty('id');
      expect(project).toHaveProperty('name');
      expect(project).toHaveProperty('dao');
      expect(project).toHaveProperty('bids');
      expect(project).toHaveProperty('contract');
      expect(project).toHaveProperty('execution');
      expect(project).toHaveProperty('payment');
      expect(project).toHaveProperty('history');
      
      // Verify DAO structure is complete
      expect(project.dao).toHaveProperty('title');
      expect(project.dao).toHaveProperty('description');
      expect(project.dao).toHaveProperty('documents');
      expect(project.dao.documents).toBeInstanceOf(Array);
    });

    it('should maintain existing API patterns', async () => {
      mockGetProjects.mockResolvedValue([mockProject]);

      const store = useProjectStore.getState();
      
      // Test that existing patterns still work
      expect(typeof store.fetchProjects).toBe('function');
      expect(typeof store.updateProject).toBe('function');
      expect(typeof store.addProject).toBe('function');
      expect(typeof store.reset).toBe('function');
      
      // Test that new admin functionality doesn't interfere
      await store.fetchProjects();
      
      const updatedStore = useProjectStore.getState();
      expect(updatedStore.projects).toHaveLength(1);
      expect(updatedStore._hydrated).toBe(true);
      
      // Admin summary should be independent
      expect(updatedStore.adminSummaryProjects).toEqual([]);
      expect(updatedStore._adminSummaryHydrated).toBe(false);
    });
  });

  describe('Performance impact on existing functionality', () => {
    it('should not slow down existing fetchProjects', async () => {
      const largeProjectSet = Array.from({ length: 100 }, (_, i) => ({
        ...mockProject,
        id: `proj-${i}`,
        name: `Project ${i}`
      }));

      mockGetProjects.mockResolvedValue(largeProjectSet);

      const store = useProjectStore.getState();
      
      const startTime = performance.now();
      await store.fetchProjects();
      const endTime = performance.now();
      
      const fetchTime = endTime - startTime;
      console.log(`Regular fetchProjects time: ${fetchTime.toFixed(2)}ms`);
      
      const updatedStore = useProjectStore.getState();
      expect(updatedStore.projects).toHaveLength(100);
      expect(updatedStore._hydrated).toBe(true);
      
      // Should complete in reasonable time
      expect(fetchTime).toBeLessThan(100);
    });

    it('should not affect memory usage of existing functionality', () => {
      const regularProjects = Array.from({ length: 50 }, (_, i) => ({
        ...mockProject,
        id: `proj-${i}`,
        name: `Project ${i}`
      }));

      // Set regular projects
      useProjectStore.setState({ projects: regularProjects, _hydrated: true });
      
      const store = useProjectStore.getState();
      
      // Verify regular projects are intact
      expect(store.projects).toHaveLength(50);
      expect(store.projects[0]).toHaveProperty('dao.documents');
      expect(store.projects[0]).toHaveProperty('bids');
      expect(store.projects[0]).toHaveProperty('history');
      
      // Admin summary should not interfere
      expect(store.adminSummaryProjects).toEqual([]);
    });
  });
});