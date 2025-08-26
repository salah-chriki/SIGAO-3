import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import { prepareFormData } from '@/lib/form-data-utils';
import { validateFiles } from '@/lib/error-handling';
import type { Project, DocumentCategory } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/organization';

// Mock dependencies to avoid Next.js issues
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api'
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({ token: 'test-token' })
  }
}));

vi.mock('@/lib/data', () => ({
  getProjects: vi.fn().mockResolvedValue([]),
  getProjectsAdminSummary: vi.fn().mockResolvedValue([]),
  getProjectsForKpis: vi.fn().mockResolvedValue([]),
  getRecentHistory: vi.fn().mockResolvedValue([])
}));

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('DAO Creation with Documents - Feature Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockClear();
  });

  it('should validate complete feature integration', async () => {
    // Test all components work together correctly
    console.log('🧪 Testing complete feature integration...');

    // 1. Test file validation
    const validFiles = [
      new File(['content1'], 'dao.pdf', { type: 'application/pdf' }),
      new File(['content2'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    ];

    const validationErrors = validateFiles(validFiles, []);
    expect(validationErrors).toHaveLength(0);
    console.log('  ✅ File validation works correctly');

    // 2. Test category mapping
    const categories: DocumentCategory[] = [
      "Dossier d'Appel d'Offres",
      "Cahier des Clauses Techniques Particulières (CCTP)"
    ];

    const backendCategories = mapCategoriesToBackend(categories);
    expect(backendCategories).toEqual([
      'DossierAppelOffres',
      'CahierClausesTechniquesParticulieres'
    ]);
    console.log('  ✅ Category mapping works correctly');

    // 3. Test FormData preparation
    const testProject: Project = {
      id: 'test-id',
      name: 'Feature Test Project',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Feature Test Project',
        description: 'Testing complete feature',
        estimatedBudget: 100000,
        expectedLaunchDate: new Date('2024-06-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const formData = prepareFormData({
      project: testProject,
      files: validFiles,
      categories: backendCategories
    });

    expect(formData.get('ProjectData')).toBe(JSON.stringify(testProject));
    expect(formData.getAll('Documents')).toHaveLength(2);
    expect(formData.get('DocumentCategories')).toBe(JSON.stringify(backendCategories));
    console.log('  ✅ FormData preparation works correctly');

    // 4. Test project store integration
    const mockResponse: Project = {
      id: 'created-123',
      name: 'Feature Test Project',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.VALIDATION_SM,
      dao: {
        title: 'Feature Test Project',
        description: 'Testing complete feature',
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
      json: async () => mockResponse
    });

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(testProject, validFiles, categories);

    expect(result).toEqual(mockResponse);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Authorization': 'Bearer test-token' },
        body: expect.any(FormData)
      })
    );
    console.log('  ✅ Project store integration works correctly');

    console.log('🎉 Complete feature integration validated successfully!');
  });

  it('should validate file upload and project creation flow', async () => {
    console.log('📁 Testing file upload and project creation flow...');

    // Test with actual backend API endpoint structure
    const testProject: Project = {
      id: 'flow-test',
      name: 'Flow Test Project',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Flow Test Project',
        description: 'Testing upload flow',
        estimatedBudget: 75000,
        expectedLaunchDate: new Date('2024-07-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const testFiles = [
      new File(['DAO content'], 'dao-specification.pdf', { type: 'application/pdf' }),
      new File(['CCTP content'], 'technical-specs.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      new File(['RC content'], 'consultation-rules.pdf', { type: 'application/pdf' })
    ];

    const testCategories: DocumentCategory[] = [
      "Dossier d'Appel d'Offres",
      "Cahier des Clauses Techniques Particulières (CCTP)",
      "Règlement de Consultation (RC)"
    ];

    // Mock successful API response
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'flow-success-123',
        name: 'Flow Test Project',
        stage: PROJECT_STAGES.VALIDATION_SM
      })
    });

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(testProject, testFiles, testCategories);

    // Verify API call structure
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Authorization': 'Bearer test-token' },
        body: expect.any(FormData)
      })
    );

    // Verify FormData structure
    const callArgs = mockFetch.mock.calls[0];
    const formData = callArgs[1].body as FormData;
    
    expect(JSON.parse(formData.get('ProjectData') as string)).toMatchObject({
      name: 'Flow Test Project'
    });
    expect(formData.getAll('Documents')).toHaveLength(3);
    expect(JSON.parse(formData.get('DocumentCategories') as string)).toEqual([
      'DossierAppelOffres',
      'CahierClausesTechniquesParticulieres',
      'ReglementConsultation'
    ]);

    expect(result?.id).toBe('flow-success-123');
    console.log('  ✅ File upload and project creation flow validated');
  });

  it('should ensure backward compatibility with existing functionality', async () => {
    console.log('🔄 Testing backward compatibility...');

    const testProject: Project = {
      id: 'compat-test',
      name: 'Compatibility Test',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Compatibility Test',
        description: 'Testing backward compatibility',
        estimatedBudget: 50000,
        expectedLaunchDate: new Date('2024-06-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Test with no documents (backward compatibility)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: 'compat-success', name: 'Compatibility Test' })
    });

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(testProject, [], []);

    expect(result).toBeDefined();
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(FormData)
      })
    );

    // Verify empty documents are handled correctly
    const callArgs = mockFetch.mock.calls[0];
    const formData = callArgs[1].body as FormData;
    expect(formData.getAll('Documents')).toHaveLength(0);
    expect(formData.get('DocumentCategories')).toBe(JSON.stringify([]));

    console.log('  ✅ Backward compatibility maintained');
  });

  it('should validate error handling and recovery', async () => {
    console.log('⚠️ Testing error handling and recovery...');

    const testProject: Project = {
      id: 'error-test',
      name: 'Error Test',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Error Test',
        description: 'Testing error handling',
        estimatedBudget: 25000,
        expectedLaunchDate: new Date('2024-06-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Test API error handling
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'Validation failed',
        errors: { Documents: ['File size too large'] }
      })
    });

    const store = useProjectStore.getState();
    const testFiles = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
    const testCategories: DocumentCategory[] = ["Autre"];

    await expect(store.addProjectWithDocuments(testProject, testFiles, testCategories))
      .rejects.toThrow();

    // Test input validation
    await expect(store.addProjectWithDocuments(null as any, [], []))
      .rejects.toThrow('Les données du projet sont requises');

    await expect(store.addProjectWithDocuments(testProject, testFiles, []))
      .rejects.toThrow('Le nombre de fichiers doit correspondre au nombre de catégories');

    console.log('  ✅ Error handling and recovery validated');
  });

  it('should validate complete end-to-end workflow', async () => {
    console.log('🔄 Testing complete end-to-end workflow...');

    // Simulate complete DAO creation workflow
    const projectData: Project = {
      id: 'e2e-workflow',
      name: 'End-to-End Workflow Test',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.VALIDATION_SM,
      dao: {
        title: 'End-to-End Workflow Test',
        description: 'Complete workflow validation',
        estimatedBudget: 150000,
        expectedLaunchDate: new Date('2024-08-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Multiple document types
    const workflowFiles = [
      new File(['DAO content'], 'dao-complete.pdf', { type: 'application/pdf' }),
      new File(['CCTP content'], 'cctp-complete.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      new File(['RC content'], 'rc-complete.pdf', { type: 'application/pdf' }),
      new File(['Plans content'], 'plans-complete.pdf', { type: 'application/pdf' }),
      new File(['Specs content'], 'specs-complete.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    ];

    const workflowCategories: DocumentCategory[] = [
      "Dossier d'Appel d'Offres",
      "Cahier des Clauses Techniques Particulières (CCTP)",
      "Règlement de Consultation (RC)",
      "Plans Techniques",
      "Spécifications Fonctionnelles"
    ];

    // Mock successful response
    const mockWorkflowResponse: Project = {
      ...projectData,
      id: 'e2e-success-456',
      stage: PROJECT_STAGES.VALIDATION_SM,
      history: [
        {
          id: 'hist-1',
          timestamp: new Date(),
          userId: 'user-1',
          role: 'ST',
          action: 'DAO_CREATED',
          stage: PROJECT_STAGES.ELABORATION,
          actionDate: new Date()
        }
      ]
    };

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => mockWorkflowResponse
    });

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(projectData, workflowFiles, workflowCategories);

    // Validate complete workflow
    expect(result).toEqual(mockWorkflowResponse);
    expect(result?.id).toBe('e2e-success-456');
    expect(result?.stage).toBe(PROJECT_STAGES.VALIDATION_SM);

    // Validate API call
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Authorization': 'Bearer test-token' },
        body: expect.any(FormData)
      })
    );

    // Validate FormData content
    const callArgs = mockFetch.mock.calls[0];
    const formData = callArgs[1].body as FormData;
    
    expect(JSON.parse(formData.get('ProjectData') as string)).toMatchObject({
      name: 'End-to-End Workflow Test',
      stage: PROJECT_STAGES.VALIDATION_SM
    });
    
    expect(formData.getAll('Documents')).toHaveLength(5);
    expect(JSON.parse(formData.get('DocumentCategories') as string)).toEqual([
      'DossierAppelOffres',
      'CahierClausesTechniquesParticulieres',
      'ReglementConsultation',
      'PlansTechniques',
      'SpecificationsFonctionnelles'
    ]);

    console.log('  ✅ Complete end-to-end workflow validated');
    console.log('🎉 All integration tests passed! Feature is production-ready.');
  });
});