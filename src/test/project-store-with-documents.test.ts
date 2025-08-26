import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { useAuthStore } from '@/stores/auth-store';
import type { Project, DocumentCategory, CreateProjectWithDocumentsRequest } from '@/lib/types';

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

// Mock the data functions
vi.mock('@/lib/data', () => ({
  getProjects: vi.fn(() => Promise.resolve([])),
  getProjectsAdminSummary: vi.fn(() => Promise.resolve([])),
  getProjectsForKpis: vi.fn(() => Promise.resolve([])),
  getRecentHistory: vi.fn(() => Promise.resolve([]))
}));

// Mock fetch
global.fetch = vi.fn();

describe('ProjectStore - addProjectWithDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store state
    useProjectStore.getState().reset();
  });

  it('should create FormData with correct structure', async () => {
    const mockProject: Project = {
      id: 'test-id',
      name: 'Test Project',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: 'ELABORATION',
      dao: {
        title: 'Test DAO',
        description: 'Test Description',
        estimatedBudget: 100000,
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockFile1 = new File(['content1'], 'test1.pdf', { type: 'application/pdf' });
    const mockFile2 = new File(['content2'], 'test2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const files = [mockFile1, mockFile2];
    
    const categories: DocumentCategory[] = ["Dossier d'Appel d'Offres", "Cahier des Clauses Techniques Particulières (CCTP)"];

    // Mock successful response
    const mockResponse = {
      ok: true,
      json: vi.fn(() => Promise.resolve({ ...mockProject, id: 'created-id' }))
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(mockProject, files, categories);

    // Verify fetch was called with correct parameters
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Authorization': 'Bearer mock-token'
        },
        body: expect.any(FormData)
      })
    );

    // Verify the result
    expect(result).toEqual({ ...mockProject, id: 'created-id' });
  });

  it('should validate input parameters', async () => {
    const store = useProjectStore.getState();

    // Test missing project
    await expect(
      store.addProjectWithDocuments(null as any, [], [])
    ).rejects.toThrow('Project data is required');

    // Test invalid files parameter
    await expect(
      store.addProjectWithDocuments({} as Project, 'not-array' as any, [])
    ).rejects.toThrow('Files must be an array');

    // Test invalid categories parameter
    await expect(
      store.addProjectWithDocuments({} as Project, [], 'not-array' as any)
    ).rejects.toThrow('Categories must be an array');

    // Test mismatched array lengths
    await expect(
      store.addProjectWithDocuments({} as Project, [new File([''], 'test.pdf')], [])
    ).rejects.toThrow('Number of files must match number of categories');
  });

  it('should handle API errors correctly', async () => {
    const mockProject = {} as Project;
    const mockFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });
    const files = [mockFile];
    const categories: DocumentCategory[] = ["Autre"];

    // Mock error response
    const mockResponse = {
      ok: false,
      status: 400,
      json: vi.fn(() => Promise.resolve({ message: 'Invalid data' }))
    };
    (global.fetch as any).mockResolvedValue(mockResponse);

    const store = useProjectStore.getState();
    
    await expect(
      store.addProjectWithDocuments(mockProject, files, categories)
    ).rejects.toThrow('Invalid data');
  });

  it('should handle network errors', async () => {
    const mockProject = {} as Project;
    const mockFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });
    const files = [mockFile];
    const categories: DocumentCategory[] = ["Autre"];

    // Mock network error
    (global.fetch as any).mockRejectedValue(new Error('Network error'));

    const store = useProjectStore.getState();
    
    await expect(
      store.addProjectWithDocuments(mockProject, files, categories)
    ).rejects.toThrow('Network error');
  });

  it('should validate File objects', async () => {
    const mockProject = {} as Project;
    const invalidFiles = ['not-a-file'] as any;
    const categories: DocumentCategory[] = ["Autre"];

    const store = useProjectStore.getState();
    
    await expect(
      store.addProjectWithDocuments(mockProject, invalidFiles, categories)
    ).rejects.toThrow('All items in files array must be File objects');
  });
});