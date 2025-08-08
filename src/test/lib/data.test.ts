import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getProjectsAdminSummary } from '@/lib/data';
import { fetchFromApi } from '@/lib/api';
import type { ProjectAdminSummary } from '@/models/project';
import type { ProjectStage } from '@/lib/types';

// Mock the fetchFromApi function
vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn()
}));

const mockFetchFromApi = vi.mocked(fetchFromApi);

describe('getProjectsAdminSummary', () => {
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should call fetchFromApi with correct parameters', async () => {
    mockFetchFromApi.mockResolvedValue(mockProjectAdminSummaryArray);

    await getProjectsAdminSummary();

    expect(mockFetchFromApi).toHaveBeenCalledWith(
      'projects/admin-summary',
      { next: { tags: ['projects-admin-summary'] } }
    );
    expect(mockFetchFromApi).toHaveBeenCalledTimes(1);
  });

  it('should return array of ProjectAdminSummary objects on success', async () => {
    mockFetchFromApi.mockResolvedValue(mockProjectAdminSummaryArray);

    const result = await getProjectsAdminSummary();

    expect(result).toEqual(mockProjectAdminSummaryArray);
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(2);
  });

  it('should return empty array when API returns empty array', async () => {
    mockFetchFromApi.mockResolvedValue([]);

    const result = await getProjectsAdminSummary();

    expect(result).toEqual([]);
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(0);
  });

  it('should return single item array when API returns single item', async () => {
    mockFetchFromApi.mockResolvedValue([mockProjectAdminSummary]);

    const result = await getProjectsAdminSummary();

    expect(result).toEqual([mockProjectAdminSummary]);
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1);
  });

  it('should handle minimal ProjectAdminSummary objects', async () => {
    const minimalProject: ProjectAdminSummary = {
      id: 'proj-minimal',
      name: 'Minimal Project',
      initiatorId: 'user-123',
      initiatorName: 'Jane Doe',
      divisionId: 'div-456',
      directionId: 'dir-789',
      stage: 'ELABORATION' as ProjectStage,
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date('2024-01-02'),
      dao: {
        estimatedBudget: 50000,
        documentsCount: 0
      }
    };

    mockFetchFromApi.mockResolvedValue([minimalProject]);

    const result = await getProjectsAdminSummary();

    expect(result).toEqual([minimalProject]);
    expect(result[0].dao.documentsCount).toBe(0);
    expect(result[0].awardedBid).toBeUndefined();
    expect(result[0].execution).toBeUndefined();
  });

  it('should propagate errors from fetchFromApi', async () => {
    const mockError = new Error('Network error');
    mockFetchFromApi.mockRejectedValue(mockError);

    await expect(getProjectsAdminSummary()).rejects.toThrow('Network error');
  });

  it('should handle API authentication errors', async () => {
    const authError = new Error('Unauthorized');
    mockFetchFromApi.mockRejectedValue(authError);

    await expect(getProjectsAdminSummary()).rejects.toThrow('Unauthorized');
  });

  it('should handle API server errors', async () => {
    const serverError = new Error('Internal Server Error');
    mockFetchFromApi.mockRejectedValue(serverError);

    await expect(getProjectsAdminSummary()).rejects.toThrow('Internal Server Error');
  });

  it('should handle projects with different execution statuses', async () => {
    const projectsWithDifferentStatuses: ProjectAdminSummary[] = [
      {
        ...mockProjectAdminSummary,
        id: 'proj-1',
        execution: { status: 'En cours' }
      },
      {
        ...mockProjectAdminSummary,
        id: 'proj-2',
        execution: { status: 'Suspendu' }
      },
      {
        ...mockProjectAdminSummary,
        id: 'proj-3',
        execution: { status: 'Terminé' }
      },
      {
        ...mockProjectAdminSummary,
        id: 'proj-4',
        execution: undefined
      }
    ];

    mockFetchFromApi.mockResolvedValue(projectsWithDifferentStatuses);

    const result = await getProjectsAdminSummary();

    expect(result).toHaveLength(4);
    expect(result[0].execution?.status).toBe('En cours');
    expect(result[1].execution?.status).toBe('Suspendu');
    expect(result[2].execution?.status).toBe('Terminé');
    expect(result[3].execution).toBeUndefined();
  });

  it('should handle projects with string and Date expectedLaunchDate', async () => {
    const projectsWithDifferentDates: ProjectAdminSummary[] = [
      {
        ...mockProjectAdminSummary,
        id: 'proj-1',
        dao: {
          ...mockProjectAdminSummary.dao,
          expectedLaunchDate: new Date('2024-06-01')
        }
      },
      {
        ...mockProjectAdminSummary,
        id: 'proj-2',
        dao: {
          ...mockProjectAdminSummary.dao,
          expectedLaunchDate: '2024-07-01'
        }
      },
      {
        ...mockProjectAdminSummary,
        id: 'proj-3',
        dao: {
          ...mockProjectAdminSummary.dao,
          expectedLaunchDate: undefined
        }
      }
    ];

    mockFetchFromApi.mockResolvedValue(projectsWithDifferentDates);

    const result = await getProjectsAdminSummary();

    expect(result).toHaveLength(3);
    expect(result[0].dao.expectedLaunchDate).toBeInstanceOf(Date);
    expect(result[1].dao.expectedLaunchDate).toBe('2024-07-01');
    expect(result[2].dao.expectedLaunchDate).toBeUndefined();
  });
});