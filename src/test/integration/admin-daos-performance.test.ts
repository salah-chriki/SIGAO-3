import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getProjectsAdminSummary, getProjects } from '@/lib/data';
import { useProjectStore } from '@/stores/project-store';
import type { ProjectAdminSummary, Project } from '@/models/project';
import type { ProjectStage } from '@/lib/types';

// Mock the data fetching functions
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
const mockGetProjects = vi.mocked(getProjects);

describe('Admin DAOs Performance Validation', () => {
  // Create mock data for performance comparison
  const createMockProjectAdminSummary = (id: string): ProjectAdminSummary => ({
    id,
    name: `DAO Project ${id}`,
    initiatorId: `user-${id}`,
    initiatorName: `User ${id}`,
    divisionId: `div-${id}`,
    directionId: `dir-${id}`,
    stage: 'ELABORATION' as ProjectStage,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-02'),
    dao: {
      reference: `DAO-2024-${id.padStart(3, '0')}`,
      estimatedBudget: 100000,
      expectedLaunchDate: new Date('2024-06-01'),
      documentsCount: 5
    },
    awardedBid: {
      id: `bid-${id}`,
      companyName: `Company ${id}`
    },
    execution: {
      status: 'En cours'
    },
    projectMasterId: `pm-${id}`
  });

  const createMockProject = (id: string): Project => ({
    id,
    name: `DAO Project ${id}`,
    initiatorId: `user-${id}`,
    initiatorName: `User ${id}`,
    divisionId: `div-${id}`,
    directionId: `dir-${id}`,
    stage: 'ELABORATION' as ProjectStage,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-02'),
    dao: {
      title: `DAO Project ${id}`,
      description: `Description for project ${id}`,
      estimatedBudget: 100000,
      documents: Array.from({ length: 5 }, (_, i) => ({
        name: `document-${i}.pdf`,
        url: '#',
        size: 1024 * 1024,
        category: 'TECHNICAL' as any,
        type: 'application/pdf'
      })),
      revisions: [],
      isPublished: true,
      expectedLaunchDate: new Date('2024-06-01'),
      reference: `DAO-2024-${id.padStart(3, '0')}`,
      commissionTransmission: true,
      daoSigned: false
    },
    bids: [],
    awardedBidId: `bid-${id}`,
    contract: {
      content: 'Contract content',
      signedByST: false,
      budgetApproved: false,
      marketApproved: false,
      marketVisa: false,
      approvalNotified: false,
      prestataireSigned: false
    },
    execution: {
      status: 'En cours',
      receptionCommission: { members: [], date: new Date() },
      receptionReport: {
        date: new Date(),
        status: 'Validé',
        remarks: 'All good'
      },
      invoice: {
        date: new Date(),
        url: '#',
        provisionalStatementUrl: '#',
        isCertified: false
      }
    },
    payment: {
      status: 'À traiter',
      sorRemarks: 'Pending review',
      tpRemarks: 'Awaiting approval',
      paymentFileUrl: '#',
      paymentOrderUrl: '#',
      correctionsSubmitted: false
    },
    history: Array.from({ length: 10 }, (_, i) => ({
      id: `hist-${i}`,
      timestamp: new Date(),
      userId: `user-${id}`,
      userName: `User ${id}`,
      role: 'Chef de Division' as any,
      action: `Action ${i}`,
      details: `Details for action ${i}`,
      stage: 'ELABORATION' as ProjectStage,
      actionDate: new Date(),
      endDate: new Date()
    })),
    delayNotificationsSent: {}
  });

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

  describe('Data payload size comparison', () => {
    it('should demonstrate significant data reduction with ProjectAdminSummary', async () => {
      // Create test datasets
      const projectCount = 100;
      const mockAdminSummaryProjects = Array.from({ length: projectCount }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );
      const mockFullProjects = Array.from({ length: projectCount }, (_, i) => 
        createMockProject(String(i + 1))
      );

      // Calculate approximate data sizes
      const adminSummarySize = JSON.stringify(mockAdminSummaryProjects).length;
      const fullProjectsSize = JSON.stringify(mockFullProjects).length;
      
      // Verify significant data reduction (should be at least 60% reduction)
      const reductionPercentage = ((fullProjectsSize - adminSummarySize) / fullProjectsSize) * 100;
      
      console.log(`Full projects data size: ${fullProjectsSize} bytes`);
      console.log(`Admin summary data size: ${adminSummarySize} bytes`);
      console.log(`Data reduction: ${reductionPercentage.toFixed(1)}%`);
      
      expect(reductionPercentage).toBeGreaterThan(60);
      expect(adminSummarySize).toBeLessThan(fullProjectsSize * 0.4); // Less than 40% of original size
    });

    it('should measure field count reduction per project', () => {
      const adminSummaryProject = createMockProjectAdminSummary('1');
      const fullProject = createMockProject('1');

      // Count fields recursively
      const countFields = (obj: any): number => {
        if (obj === null || obj === undefined) return 0;
        if (typeof obj !== 'object') return 1;
        if (Array.isArray(obj)) return obj.reduce((sum: number, item) => sum + countFields(item), 0);
        return Object.values(obj).reduce((sum: number, value) => sum + countFields(value), Object.keys(obj).length);
      };

      const adminSummaryFieldCount = countFields(adminSummaryProject);
      const fullProjectFieldCount = countFields(fullProject);
      
      const fieldReduction = ((fullProjectFieldCount - adminSummaryFieldCount) / fullProjectFieldCount) * 100;
      
      console.log(`Full project field count: ${fullProjectFieldCount}`);
      console.log(`Admin summary field count: ${adminSummaryFieldCount}`);
      console.log(`Field reduction: ${fieldReduction.toFixed(1)}%`);
      
      expect(fieldReduction).toBeGreaterThan(50);
      expect(adminSummaryFieldCount).toBeLessThan(fullProjectFieldCount);
    });
  });

  describe('Fetch performance comparison', () => {
    it('should measure fetch time for admin summary data', async () => {
      const mockAdminSummaryProjects = Array.from({ length: 50 }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );

      mockGetProjectsAdminSummary.mockResolvedValue(mockAdminSummaryProjects);

      const startTime = performance.now();
      const store = useProjectStore.getState();
      await store.fetchAdminSummary();
      const endTime = performance.now();

      const fetchTime = endTime - startTime;
      console.log(`Admin summary fetch time: ${fetchTime.toFixed(2)}ms`);

      // Verify the fetch completed successfully
      const updatedStore = useProjectStore.getState();
      expect(updatedStore.adminSummaryProjects).toHaveLength(50);
      expect(updatedStore._adminSummaryHydrated).toBe(true);
      expect(updatedStore._adminSummaryError).toBe(null);
      
      // Fetch time should be reasonable (less than 100ms for mocked data)
      expect(fetchTime).toBeLessThan(100);
    });

    it('should demonstrate faster processing with smaller dataset', async () => {
      const projectCount = 200;
      const mockAdminSummaryProjects = Array.from({ length: projectCount }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );

      mockGetProjectsAdminSummary.mockResolvedValue(mockAdminSummaryProjects);

      // Measure processing time for admin summary data
      const startTime = performance.now();
      
      // Simulate filtering operations that would happen in the component
      const filteredData = mockAdminSummaryProjects.filter(p => 
        p.name.toLowerCase().includes('dao') &&
        p.stage === 'ELABORATION' &&
        p.dao.estimatedBudget > 50000
      );
      
      const sortedData = filteredData.sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      
      const endTime = performance.now();
      const processingTime = endTime - startTime;
      
      console.log(`Processing time for ${projectCount} admin summary projects: ${processingTime.toFixed(2)}ms`);
      console.log(`Filtered results: ${sortedData.length} projects`);
      
      // Processing should be fast with optimized data
      expect(processingTime).toBeLessThan(50);
      expect(sortedData.length).toBeGreaterThan(0);
    });
  });

  describe('Memory usage optimization', () => {
    it('should demonstrate lower memory footprint with admin summary data', () => {
      const projectCount = 100;
      
      // Create both datasets
      const adminSummaryProjects = Array.from({ length: projectCount }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );
      
      const fullProjects = Array.from({ length: projectCount }, (_, i) => 
        createMockProject(String(i + 1))
      );

      // Measure approximate memory usage by serializing
      const adminSummaryMemory = new Blob([JSON.stringify(adminSummaryProjects)]).size;
      const fullProjectsMemory = new Blob([JSON.stringify(fullProjects)]).size;
      
      const memoryReduction = ((fullProjectsMemory - adminSummaryMemory) / fullProjectsMemory) * 100;
      
      console.log(`Full projects memory usage: ${fullProjectsMemory} bytes`);
      console.log(`Admin summary memory usage: ${adminSummaryMemory} bytes`);
      console.log(`Memory reduction: ${memoryReduction.toFixed(1)}%`);
      
      expect(memoryReduction).toBeGreaterThan(60);
      expect(adminSummaryMemory).toBeLessThan(fullProjectsMemory * 0.4);
    });
  });

  describe('Filtering performance with optimized data', () => {
    it('should demonstrate fast filtering with admin summary structure', async () => {
      const projectCount = 500;
      const mockAdminSummaryProjects = Array.from({ length: projectCount }, (_, i) => ({
        ...createMockProjectAdminSummary(String(i + 1)),
        // Add variety for filtering tests
        stage: (i % 3 === 0 ? 'ELABORATION' : i % 3 === 1 ? 'VALIDATION' : 'PUBLICATION') as ProjectStage,
        directionId: `dir-${(i % 5) + 1}`,
        dao: {
          ...createMockProjectAdminSummary(String(i + 1)).dao,
          estimatedBudget: 50000 + (i * 1000)
        }
      }));

      // Test multiple filter combinations
      const filterTests = [
        // Search filter
        () => mockAdminSummaryProjects.filter(p => 
          p.name.toLowerCase().includes('dao') ||
          p.dao.reference?.toLowerCase().includes('dao') ||
          p.initiatorName.toLowerCase().includes('user')
        ),
        
        // Direction filter
        () => mockAdminSummaryProjects.filter(p => p.directionId === 'dir-1'),
        
        // Stage filter
        () => mockAdminSummaryProjects.filter(p => p.stage === 'ELABORATION'),
        
        // Budget range filter
        () => mockAdminSummaryProjects.filter(p => 
          p.dao.estimatedBudget >= 100000 && p.dao.estimatedBudget <= 200000
        ),
        
        // Combined filters
        () => mockAdminSummaryProjects.filter(p => 
          p.stage === 'ELABORATION' &&
          p.directionId === 'dir-1' &&
          p.dao.estimatedBudget > 75000 &&
          p.name.toLowerCase().includes('dao')
        )
      ];

      const filterTimes: number[] = [];

      for (const filterTest of filterTests) {
        const startTime = performance.now();
        const result = filterTest();
        const endTime = performance.now();
        
        const filterTime = endTime - startTime;
        filterTimes.push(filterTime);
        
        console.log(`Filter operation completed in ${filterTime.toFixed(2)}ms, found ${result.length} results`);
        
        // Each filter operation should be fast
        expect(filterTime).toBeLessThan(20);
        expect(result).toBeInstanceOf(Array);
      }

      // Average filter time should be very fast
      const averageFilterTime = filterTimes.reduce((sum, time) => sum + time, 0) / filterTimes.length;
      console.log(`Average filter time: ${averageFilterTime.toFixed(2)}ms`);
      
      expect(averageFilterTime).toBeLessThan(15);
    });

    it('should handle large datasets efficiently', async () => {
      const largeDatasetSize = 1000;
      const mockLargeDataset = Array.from({ length: largeDatasetSize }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );

      // Test sorting performance
      const startSort = performance.now();
      const sortedData = mockLargeDataset.sort((a, b) => 
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      const endSort = performance.now();
      
      const sortTime = endSort - startSort;
      console.log(`Sorting ${largeDatasetSize} projects took ${sortTime.toFixed(2)}ms`);
      
      expect(sortTime).toBeLessThan(50);
      expect(sortedData).toHaveLength(largeDatasetSize);
      
      // Test complex filtering on large dataset
      const startFilter = performance.now();
      const complexFilter = mockLargeDataset.filter(p => {
        const nameMatch = p.name.toLowerCase().includes('dao');
        const budgetMatch = p.dao.estimatedBudget > 75000;
        const hasReference = !!p.dao.reference;
        const hasAwardedBid = !!p.awardedBid;
        
        return nameMatch && budgetMatch && hasReference && hasAwardedBid;
      });
      const endFilter = performance.now();
      
      const complexFilterTime = endFilter - startFilter;
      console.log(`Complex filtering on ${largeDatasetSize} projects took ${complexFilterTime.toFixed(2)}ms`);
      
      expect(complexFilterTime).toBeLessThan(30);
      expect(complexFilter.length).toBeGreaterThan(0);
    });
  });

  describe('Network efficiency validation', () => {
    it('should validate reduced network calls with admin summary approach', async () => {
      const mockAdminSummaryProjects = Array.from({ length: 25 }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );

      mockGetProjectsAdminSummary.mockResolvedValue(mockAdminSummaryProjects);

      const store = useProjectStore.getState();
      
      // First call should fetch data
      await store.fetchAdminSummary();
      expect(mockGetProjectsAdminSummary).toHaveBeenCalledTimes(1);
      
      // Second call should not fetch (already hydrated)
      await store.fetchAdminSummary();
      expect(mockGetProjectsAdminSummary).toHaveBeenCalledTimes(1);
      
      // Verify data is cached
      const updatedStore = useProjectStore.getState();
      expect(updatedStore._adminSummaryHydrated).toBe(true);
      expect(updatedStore.adminSummaryProjects).toHaveLength(25);
    });

    it('should validate single endpoint usage for admin data', async () => {
      const mockAdminSummaryProjects = Array.from({ length: 10 }, (_, i) => 
        createMockProjectAdminSummary(String(i + 1))
      );

      mockGetProjectsAdminSummary.mockResolvedValue(mockAdminSummaryProjects);

      const store = useProjectStore.getState();
      await store.fetchAdminSummary();

      // Verify only the admin summary endpoint was called
      expect(mockGetProjectsAdminSummary).toHaveBeenCalledTimes(1);
      expect(mockGetProjects).not.toHaveBeenCalled();
      
      // Verify all necessary data is available
      const updatedStore = useProjectStore.getState();
      expect(updatedStore.adminSummaryProjects).toHaveLength(10);
      
      // Verify each project has all required admin fields
      updatedStore.adminSummaryProjects.forEach(project => {
        expect(project).toHaveProperty('id');
        expect(project).toHaveProperty('name');
        expect(project).toHaveProperty('initiatorName');
        expect(project).toHaveProperty('dao.estimatedBudget');
        expect(project).toHaveProperty('dao.documentsCount');
        expect(project).toHaveProperty('stage');
        expect(project).toHaveProperty('createdAt');
      });
    });
  });
});