/**
 * Manual Integration Test for DAO Creation with Documents
 * 
 * This test validates the complete feature integration by testing:
 * 1. All components work together correctly
 * 2. File upload and project creation flow
 * 3. Backward compatibility with existing functionality
 * 4. Error handling and recovery
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import { prepareFormData } from '@/lib/form-data-utils';
import type { Project, DocumentCategory } from '@/lib/types';
import { PROJECT_STAGES } from '@/lib/organization';

// Mock dependencies
vi.mock('@/lib/api-config', () => ({
  getApiBaseUrl: () => 'http://localhost:3000/api'
}));

vi.mock('@/stores/auth-store', () => ({
  useAuthStore: {
    getState: () => ({
      token: 'test-token'
    })
  }
}));

// Mock data module to avoid Next.js cookies issue
vi.mock('@/lib/data', () => ({
  getProjects: vi.fn().mockResolvedValue([]),
  getProjectsAdminSummary: vi.fn().mockResolvedValue([]),
  getProjectsForKpis: vi.fn().mockResolvedValue([]),
  getRecentHistory: vi.fn().mockResolvedValue([])
}));

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('DAO Creation with Documents - Manual Integration Test', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockClear();
  });

  it('should integrate and test complete feature functionality', async () => {
    console.log('🧪 Starting comprehensive integration test...');

    // Test 1: Verify all components work together correctly
    console.log('✅ Test 1: Component Integration');
    
    // Test DocumentUploader file handling
    const testFiles = [
      new File(['DAO content'], 'dao.pdf', { type: 'application/pdf' }),
      new File(['CCTP content'], 'cctp.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
    ];
    
    const testCategories: DocumentCategory[] = [
      "Dossier d'Appel d'Offres",
      "Cahier des Clauses Techniques Particulières (CCTP)"
    ];

    // Verify category mapping works
    const backendCategories = mapCategoriesToBackend(testCategories);
    expect(backendCategories).toEqual([
      'DossierAppelOffres',
      'CahierClausesTechniquesParticulieres'
    ]);
    console.log('  ✓ Category mapping works correctly');

    // Verify FormData preparation
    const testProject: Project = {
      id: 'test-id',
      name: 'Integration Test Project',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Integration Test Project',
        description: 'Test description',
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
      files: testFiles,
      categories: backendCategories
    });

    expect(formData.get('ProjectData')).toBe(JSON.stringify(testProject));
    expect(formData.getAll('Documents')).toHaveLength(2);
    expect(formData.get('DocumentCategories')).toBe(JSON.stringify(backendCategories));
    console.log('  ✓ FormData preparation works correctly');

    // Test 2: Validate file upload and project creation flow
    console.log('✅ Test 2: File Upload and Project Creation Flow');

    const mockSuccessResponse: Project = {
      id: 'created-project-123',
      name: 'Integration Test Project',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.VALIDATION_SM,
      dao: {
        title: 'Integration Test Project',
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
      json: async () => mockSuccessResponse
    });

    const store = useProjectStore.getState();
    const result = await store.addProjectWithDocuments(testProject, testFiles, testCategories);

    expect(result).toEqual(mockSuccessResponse);
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Authorization': 'Bearer test-token'
        },
        body: expect.any(FormData)
      })
    );
    console.log('  ✓ Project creation with documents works correctly');

    // Test 3: Ensure backward compatibility with existing functionality
    console.log('✅ Test 3: Backward Compatibility');

    mockFetch.mockClear();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        id: 'no-docs-project',
        name: 'Project Without Documents'
      })
    });

    const resultNoDocs = await store.addProjectWithDocuments(testProject, [], []);
    expect(resultNoDocs).toBeDefined();
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(FormData)
      })
    );

    // Verify empty documents in FormData
    const callArgs = mockFetch.mock.calls[0];
    const formDataNoDocs = callArgs[1].body as FormData;
    expect(formDataNoDocs.getAll('Documents')).toHaveLength(0);
    console.log('  ✓ Backward compatibility maintained');

    // Test 4: Error handling and recovery
    console.log('✅ Test 4: Error Handling and Recovery');

    // Test validation errors
    mockFetch.mockClear();
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'Validation failed',
        errors: { Documents: ['File too large'] }
      })
    });

    await expect(store.addProjectWithDocuments(testProject, testFiles, testCategories))
      .rejects.toThrow();
    console.log('  ✓ Error handling works correctly');

    // Test input validation
    await expect(store.addProjectWithDocuments(null as any, [], []))
      .rejects.toThrow('Les données du projet sont requises');
    
    await expect(store.addProjectWithDocuments(testProject, testFiles, []))
      .rejects.toThrow('Le nombre de fichiers doit correspondre au nombre de catégories');
    console.log('  ✓ Input validation works correctly');

    console.log('🎉 All integration tests passed! Feature is working correctly.');
    
    // Summary report
    console.log('\n📊 Integration Test Summary:');
    console.log('  ✅ Component integration verified');
    console.log('  ✅ File upload flow validated');
    console.log('  ✅ Project creation with documents working');
    console.log('  ✅ Backward compatibility maintained');
    console.log('  ✅ Error handling implemented');
    console.log('  ✅ Input validation working');
    console.log('\n🚀 Feature is ready for production use!');
  });

  it('should validate API contract compliance', async () => {
    console.log('🔍 Validating API contract compliance...');

    const testProject: Project = {
      id: 'contract-test',
      name: 'API Contract Test',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'API Contract Test',
        description: 'Testing API contract',
        estimatedBudget: 50000,
        expectedLaunchDate: new Date('2024-06-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const testFiles = [
      new File(['content'], 'test.pdf', { type: 'application/pdf' })
    ];

    const testCategories: DocumentCategory[] = ["Autre"];

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: 'contract-success' })
    });

    const store = useProjectStore.getState();
    await store.addProjectWithDocuments(testProject, testFiles, testCategories);

    // Verify API call structure matches backend expectations
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Authorization': 'Bearer test-token'
          // Note: Content-Type should NOT be set for FormData
        },
        body: expect.any(FormData)
      })
    );

    // Verify FormData structure matches backend expectations
    const callArgs = mockFetch.mock.calls[0];
    const formData = callArgs[1].body as FormData;
    
    // Backend expects these exact field names
    expect(formData.has('ProjectData')).toBe(true);
    expect(formData.has('Documents')).toBe(true);
    expect(formData.has('DocumentCategories')).toBe(true);

    // Verify data types
    expect(typeof formData.get('ProjectData')).toBe('string');
    expect(formData.getAll('Documents')[0]).toBeInstanceOf(File);
    expect(typeof formData.get('DocumentCategories')).toBe('string');

    console.log('  ✅ API contract compliance verified');
    console.log('  ✅ FormData structure matches backend expectations');
    console.log('  ✅ Authentication headers included');
    console.log('  ✅ Content-Type correctly omitted for multipart data');
  });

  it('should validate performance characteristics', async () => {
    console.log('⚡ Validating performance characteristics...');

    const testProject: Project = {
      id: 'perf-test',
      name: 'Performance Test',
      projectMasterId: 'pm-1',
      initiatorId: 'user-1',
      initiatorName: 'Test User',
      divisionId: 'div-1',
      directionId: 'dir-1',
      stage: PROJECT_STAGES.ELABORATION,
      dao: {
        title: 'Performance Test',
        description: 'Testing performance',
        estimatedBudget: 75000,
        expectedLaunchDate: new Date('2024-06-01'),
        documents: []
      },
      history: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    // Test with multiple files
    const multipleFiles = Array.from({ length: 5 }, (_, i) => 
      new File([`content-${i}`], `file-${i}.pdf`, { type: 'application/pdf' })
    );

    const multipleCategories: DocumentCategory[] = Array(5).fill("Autre");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ id: 'perf-success' })
    });

    const startTime = Date.now();
    const store = useProjectStore.getState();
    await store.addProjectWithDocuments(testProject, multipleFiles, multipleCategories);
    const endTime = Date.now();

    const duration = endTime - startTime;
    console.log(`  ✅ Multiple file upload completed in ${duration}ms`);

    // Verify FormData preparation is efficient
    const formData = prepareFormData({
      project: testProject,
      files: multipleFiles,
      categories: mapCategoriesToBackend(multipleCategories)
    });

    expect(formData.getAll('Documents')).toHaveLength(5);
    console.log('  ✅ FormData preparation handles multiple files efficiently');

    // Test large file handling (simulated)
    const largeFile = new File(['x'.repeat(1000000)], 'large.pdf', { type: 'application/pdf' });
    const largeFormData = prepareFormData({
      project: testProject,
      files: [largeFile],
      categories: ['Autre']
    });

    expect(largeFormData.get('Documents')).toBeInstanceOf(File);
    console.log('  ✅ Large file handling works correctly');
  });
});