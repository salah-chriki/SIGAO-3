import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import { prepareFormData } from '@/lib/form-data-utils';
import type { Project, DocumentCategory } from '@/lib/types';
import { PROJECT_STAGES, HISTORY_ACTIONS } from '@/lib/organization';

// Mock the API config
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api'
}));

// Mock the auth store
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({
      token: 'mock-token'
    })
  }
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('DAO Creation with Documents - Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Project Store Integration', () => {
    it('should successfully create project with documents using addProjectWithDocuments', async () => {
      // Mock successful API response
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

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockCreatedProject
      });

      // Create test project data
      const projectData: Project = {
        id: 'temp-id',
        name: 'Test DAO Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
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

      // Create test files
      const files = [
        new File(['content1'], 'dao.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      ];

      const categories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Cahier des Clauses Techniques Particulières (CCTP)"
      ];

      // Get the store instance
      const store = useProjectStore.getState();

      // Call the method
      const result = await store.addProjectWithDocuments(projectData, files, categories);

      // Verify the result
      expect(result).toEqual(mockCreatedProject);

      // Verify the API was called correctly
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/projects/with-documents',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Authorization': 'Bearer mock-token'
          },
          body: expect.any(FormData)
        })
      );

      // Verify FormData was prepared correctly
      const callArgs = mockFetch.mock.calls[0];
      const formData = callArgs[1].body as FormData;
      
      expect(formData.get('ProjectData')).toBe(JSON.stringify(projectData));
      expect(formData.getAll('Documents')).toHaveLength(2);
      expect(formData.get('DocumentCategories')).toBe(JSON.stringify(['DossierAppelOffres', 'CahierClausesTechniquesParticulieres']));
    });

    it('should handle API errors gracefully', async () => {
      // Mock API error response
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          message: 'Validation failed',
          errors: {
            'Documents': ['File size too large']
          }
        })
      });

      const projectData: Project = {
        id: 'temp-id',
        name: 'Test DAO Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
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

      const files = [new File(['content'], 'large-file.pdf', { type: 'application/pdf' })];
      const categories: DocumentCategory[] = ["Dossier d'Appel d'Offres"];

      const store = useProjectStore.getState();

      // Expect the method to throw an error
      await expect(store.addProjectWithDocuments(projectData, files, categories))
        .rejects.toThrow('File size too large');
    });

    it('should validate input parameters', async () => {
      const store = useProjectStore.getState();

      // Test with null project
      await expect(store.addProjectWithDocuments(null as any, [], []))
        .rejects.toThrow('Les données du projet sont requises');

      // Test with non-array files
      await expect(store.addProjectWithDocuments({} as Project, 'not-array' as any, []))
        .rejects.toThrow('Les fichiers doivent être fournis sous forme de tableau');

      // Test with mismatched files and categories length
      const files = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      const categories: DocumentCategory[] = [];
      
      await expect(store.addProjectWithDocuments({} as Project, files, categories))
        .rejects.toThrow('Le nombre de fichiers doit correspondre au nombre de catégories');
    });

    it('should handle network errors with retry logic', async () => {
      // Mock network error on first call, success on retry
      mockFetch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ id: 'dao-retry-success' })
        });

      const projectData: Project = {
        id: 'temp-id',
        name: 'Retry Test Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Retry Test Project',
          description: 'Test description',
          estimatedBudget: 50000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const files = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      const categories: DocumentCategory[] = ["Autre"];

      const store = useProjectStore.getState();
      const result = await store.addProjectWithDocuments(projectData, files, categories);

      // Should succeed after retry
      expect(result).toEqual({ id: 'dao-retry-success' });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('Document Category Mapping', () => {
    it('should correctly map frontend categories to backend enum values', () => {
      const frontendCategories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Cahier des Clauses Techniques Particulières (CCTP)",
        "Règlement de Consultation (RC)",
        "Plans Techniques",
        "Spécifications Fonctionnelles",
        "Contrat",
        "Autre"
      ];

      const backendCategories = mapCategoriesToBackend(frontendCategories);

      expect(backendCategories).toEqual([
        'DossierAppelOffres',
        'CahierClausesTechniquesParticulieres',
        'ReglementConsultation',
        'PlansTechniques',
        'SpecificationsFonctionnelles',
        'Contrat',
        'Autre'
      ]);
    });

    it('should handle unknown categories by defaulting to "Autre"', () => {
      const unknownCategories = ['Unknown Category' as DocumentCategory];
      const backendCategories = mapCategoriesToBackend(unknownCategories);
      
      expect(backendCategories).toEqual(['Autre']);
    });
  });

  describe('FormData Preparation', () => {
    it('should correctly prepare FormData for multipart request', () => {
      const project: Project = {
        id: 'test-id',
        name: 'Test Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Test Project',
          description: 'Test description',
          estimatedBudget: 75000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const files = [
        new File(['content1'], 'file1.pdf', { type: 'application/pdf' }),
        new File(['content2'], 'file2.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
      ];

      const categories = ['DossierAppelOffres', 'CahierClausesTechniquesParticulieres'];

      const formData = prepareFormData({ project, files, categories });

      // Verify FormData structure
      expect(formData.get('ProjectData')).toBe(JSON.stringify(project));
      expect(formData.getAll('Documents')).toHaveLength(2);
      expect(formData.get('DocumentCategories')).toBe(JSON.stringify(categories));

      // Verify files are correctly attached
      const attachedFiles = formData.getAll('Documents') as File[];
      expect(attachedFiles[0].name).toBe('file1.pdf');
      expect(attachedFiles[1].name).toBe('file2.docx');
    });

    it('should handle empty files array', () => {
      const project: Project = {
        id: 'test-id',
        name: 'Test Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Test Project',
          description: 'Test description',
          estimatedBudget: 75000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const formData = prepareFormData({ project, files: [], categories: [] });

      expect(formData.get('ProjectData')).toBe(JSON.stringify(project));
      expect(formData.getAll('Documents')).toHaveLength(0);
      expect(formData.get('DocumentCategories')).toBe(JSON.stringify([]));
    });
  });

  describe('End-to-End Workflow Validation', () => {
    it('should validate complete document upload workflow', async () => {
      // Mock successful API response
      const mockCreatedProject: Project = {
        id: 'dao-e2e-test',
        name: 'E2E Test Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.VALIDATION_SM,
        dao: {
          title: 'E2E Test Project',
          description: 'End-to-end test description',
          estimatedBudget: 200000,
          expectedLaunchDate: new Date('2024-07-01'),
          documents: []
        },
        history: [
          {
            id: 'hist-1',
            timestamp: new Date(),
            userId: 'user-1',
            role: 'ST',
            action: HISTORY_ACTIONS.DAO_CREATED,
            stage: PROJECT_STAGES.ELABORATION,
            actionDate: new Date()
          },
          {
            id: 'hist-2',
            timestamp: new Date(),
            userId: 'user-1',
            role: 'ST',
            action: HISTORY_ACTIONS.DAO_SUBMITTED_SM,
            stage: PROJECT_STAGES.VALIDATION_SM,
            actionDate: new Date()
          }
        ],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockCreatedProject
      });

      // Simulate complete workflow
      const projectData: Project = {
        id: 'temp-e2e-id',
        name: 'E2E Test Project',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.VALIDATION_SM,
        dao: {
          title: 'E2E Test Project',
          description: 'End-to-end test description',
          estimatedBudget: 200000,
          expectedLaunchDate: new Date('2024-07-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      // Create multiple document types
      const files = [
        new File(['DAO content'], 'dao-specification.pdf', { type: 'application/pdf' }),
        new File(['CCTP content'], 'technical-specs.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
        new File(['RC content'], 'consultation-rules.pdf', { type: 'application/pdf' }),
        new File(['Plans content'], 'technical-plans.pdf', { type: 'application/pdf' })
      ];

      const categories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Cahier des Clauses Techniques Particulières (CCTP)",
        "Règlement de Consultation (RC)",
        "Plans Techniques"
      ];

      // Track progress
      const progressUpdates: Array<{ loaded: number; total: number; percentage: number }> = [];
      const onProgress = (progress: { loaded: number; total: number; percentage: number }) => {
        progressUpdates.push(progress);
      };

      const store = useProjectStore.getState();
      const result = await store.addProjectWithDocuments(projectData, files, categories, onProgress);

      // Verify successful creation
      expect(result).toEqual(mockCreatedProject);
      expect(result?.id).toBe('dao-e2e-test');
      expect(result?.stage).toBe(PROJECT_STAGES.VALIDATION_SM);
      expect(result?.history).toHaveLength(2);

      // Verify API call structure
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/projects/with-documents',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Authorization': 'Bearer mock-token'
          },
          body: expect.any(FormData)
        })
      );

      // Verify FormData content
      const callArgs = mockFetch.mock.calls[0];
      const formData = callArgs[1].body as FormData;
      
      expect(JSON.parse(formData.get('ProjectData') as string)).toMatchObject({
        name: 'E2E Test Project',
        stage: PROJECT_STAGES.VALIDATION_SM
      });
      
      expect(formData.getAll('Documents')).toHaveLength(4);
      expect(JSON.parse(formData.get('DocumentCategories') as string)).toEqual([
        'DossierAppelOffres',
        'CahierClausesTechniquesParticulieres',
        'ReglementConsultation',
        'PlansTechniques'
      ]);
    });

    it('should handle backward compatibility with projects without documents', async () => {
      // Mock successful API response for regular project creation
      const mockCreatedProject: Project = {
        id: 'dao-no-docs',
        name: 'Project Without Documents',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Project Without Documents',
          description: 'Simple project description',
          estimatedBudget: 50000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockCreatedProject
      });

      const projectData: Project = {
        id: 'temp-no-docs',
        name: 'Project Without Documents',
        projectMasterId: 'pm-1',
        initiatorId: 'user-1',
        initiatorName: 'John Doe',
        divisionId: 'div-1',
        directionId: 'dir-1',
        stage: PROJECT_STAGES.ELABORATION,
        dao: {
          title: 'Project Without Documents',
          description: 'Simple project description',
          estimatedBudget: 50000,
          expectedLaunchDate: new Date('2024-06-01'),
          documents: []
        },
        history: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const store = useProjectStore.getState();
      const result = await store.addProjectWithDocuments(projectData, [], []);

      // Should still work with empty files/categories
      expect(result).toEqual(mockCreatedProject);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/projects/with-documents',
        expect.objectContaining({
          method: 'POST',
          body: expect.any(FormData)
        })
      );

      // Verify empty documents in FormData
      const callArgs = mockFetch.mock.calls[0];
      const formData = callArgs[1].body as FormData;
      expect(formData.getAll('Documents')).toHaveLength(0);
      expect(formData.get('DocumentCategories')).toBe(JSON.stringify([]));
    });
  });
});