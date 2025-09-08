import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useProjectStore } from '@/stores/project-store';
import type { Project } from '@/models/project';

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

// Mock fetch for XMLHttpRequest simulation
const mockXMLHttpRequest = vi.fn();
global.XMLHttpRequest = mockXMLHttpRequest as any;

describe('Upload Progress Tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Mock XMLHttpRequest
    const mockXhr = {
      upload: {
        addEventListener: vi.fn()
      },
      addEventListener: vi.fn(),
      open: vi.fn(),
      setRequestHeader: vi.fn(),
      send: vi.fn(),
      timeout: 0,
      status: 200,
      responseText: JSON.stringify({ id: 'test-project', name: 'Test Project' })
    };
    
    mockXMLHttpRequest.mockImplementation(() => mockXhr);
  });

  it('should call progress callback when provided', async () => {
    const mockProject = {
      id: 'test-project',
      name: 'Test Project'
    } as Project;
    
    const mockFile = new File(['test content'], 'test.pdf', { type: 'application/pdf' });
    const files = [mockFile];
    const categories = ['Autre'] as any;
    
    const progressCallback = vi.fn();
    
    const store = useProjectStore.getState();
    
    // Start the upload (it will use XMLHttpRequest with progress callback)
    const uploadPromise = store.addProjectWithDocuments(mockProject, files, categories, progressCallback);
    
    // Get the mocked XMLHttpRequest instance
    const xhrInstance = mockXMLHttpRequest.mock.results[0].value;
    
    // Verify that progress event listener was added
    expect(xhrInstance.upload.addEventListener).toHaveBeenCalledWith('progress', expect.any(Function));
    
    // Simulate progress event
    const progressHandler = xhrInstance.upload.addEventListener.mock.calls[0][1];
    progressHandler({
      lengthComputable: true,
      loaded: 500,
      total: 1000
    });
    
    // Verify progress callback was called
    expect(progressCallback).toHaveBeenCalledWith({
      loaded: 500,
      total: 1000,
      percentage: 50
    });
    
    // Simulate successful response
    const loadHandler = xhrInstance.addEventListener.mock.calls.find(
      (call: any) => call[0] === 'load'
    )[1];
    loadHandler();
    
    // Wait for the promise to resolve
    const result = await uploadPromise;
    expect(result).toEqual({ id: 'test-project', name: 'Test Project' });
  });

  it('should use fetch API when no progress callback is provided', async () => {
    const mockProject = {
      id: 'test-project',
      name: 'Test Project'
    } as Project;
    
    const mockFile = new File(['test content'], 'test.pdf', { type: 'application/pdf' });
    const files = [mockFile];
    const categories = ['Autre'] as any;
    
    // Mock fetch
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: 'test-project', name: 'Test Project' })
    });
    
    const store = useProjectStore.getState();
    
    // Call without progress callback
    const result = await store.addProjectWithDocuments(mockProject, files, categories);
    
    // Verify fetch was called instead of XMLHttpRequest
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/projects/with-documents',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Authorization': 'Bearer mock-token'
        })
      })
    );
    
    // XMLHttpRequest should not have been used
    expect(mockXMLHttpRequest).not.toHaveBeenCalled();
    
    expect(result).toEqual({ id: 'test-project', name: 'Test Project' });
  });
});