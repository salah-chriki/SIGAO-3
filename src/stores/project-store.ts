import { Project, ProjectAdminSummary, transformAndValidateProjectAdminSummaryArray, ProjectKpis, HistoryEvent } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjects, getProjectsAdminSummary, getProjectsForKpis, getRecentHistory } from '@/lib/data';
import { useAuthStore } from './auth-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import type { DocumentCategory, CreateProjectWithDocumentsRequest, CreateProjectWithDocumentsResponse } from '@/lib/types';
import { retryWithBackoff, categorizeError, DEFAULT_RETRY_CONFIG } from '@/lib/error-handling';
import { prepareFormData } from '@/lib/form-data-utils';

const API_URL = getApiBaseUrl();


interface ProjectState {
  projects: Project[];
  adminSummaryProjects: ProjectAdminSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  fetchProjects: () => Promise<void>;
  fetchAdminSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  /**
   * Creates a new project with document attachments
   * @param project - Project data to create
   * @param files - Array of File objects to upload
   * @param categories - Array of document categories corresponding to files
   * @param onProgress - Optional callback for upload progress updates
   * @returns Promise resolving to created Project or undefined on failure
   */
  addProjectWithDocuments: (
    project: Project, 
    files: File[], 
    categories: DocumentCategory[],
    onProgress?: (progress: { loaded: number; total: number; percentage: number }) => void
  ) => Promise<Project | undefined>;
  reset: () => void;
  _hydrated: boolean;
  _adminSummaryHydrated: boolean;
  _adminSummaryLoading: boolean;
  _adminSummaryError: string | null;
  _recentHistoryHydrated: boolean;
  _projectsForKpisHydrated: boolean;
}

const initialState: Pick<ProjectState, 'projects' | 'projectsForKpis' | 'adminSummaryProjects' | 'recentHistory' | '_hydrated' | '_adminSummaryHydrated' | '_adminSummaryLoading' | '_adminSummaryError' | '_recentHistoryHydrated' | '_projectsForKpisHydrated'> = {
  projects: [] as Project[],
  adminSummaryProjects: [] as ProjectAdminSummary[],
  projectsForKpis: [],
  recentHistory: [],
  _hydrated: false,
  _adminSummaryHydrated: false,
  _adminSummaryLoading: false,
  _adminSummaryError: null,
  _recentHistoryHydrated: false,
  _projectsForKpisHydrated: false,
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialState,
  fetchRecentHistory: async () => {
    if (get()._recentHistoryHydrated) return;
    try {
      const recentHistory = await getRecentHistory();
      set({ recentHistory, _recentHistoryHydrated: true });
    } catch (error) {
      console.error("Error in fetchRecentHistory:", error);
    }
  },
  fetchProjects: async () => {
    if(get()._hydrated) return;
    try {
      const projects = await getProjects();
      if(Array.isArray(projects)) {
        set({ projects, _hydrated: true });
      }
    } catch (error) {
      console.error("Error in fetchProjects:", error);
    }
  },
  fetchAdminSummary: async () => {
    if(get()._adminSummaryHydrated) return;
    
    set({ _adminSummaryLoading: true, _adminSummaryError: null });
    
    try {
      const rawData = await getProjectsAdminSummary();
      
      // Transform and validate the data
      const adminSummaryProjects = transformAndValidateProjectAdminSummaryArray(rawData);
      
      set({ 
        adminSummaryProjects, 
        _adminSummaryHydrated: true, 
        _adminSummaryLoading: false,
        _adminSummaryError: null
      });
    } catch (error) {
      console.error("Error in fetchAdminSummary:", error);
      
      let errorMessage = 'Une erreur inattendue est survenue';
      
      if (error instanceof Error) {
        if (error.message.includes('fetch')) {
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez votre connexion internet.';
        } else if (error.message.includes('401') || error.message.includes('Unauthorized')) {
          errorMessage = 'Votre session a expiré. Veuillez vous reconnecter.';
        } else if (error.message.includes('403') || error.message.includes('Forbidden')) {
          errorMessage = 'Vous n\'avez pas les permissions nécessaires pour accéder à ces données.';
        } else if (error.message.includes('404') || error.message.includes('Not Found')) {
          errorMessage = 'Le service demandé n\'est pas disponible.';
        } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
          errorMessage = 'Une erreur serveur est survenue. Veuillez réessayer plus tard.';
        } else {
          errorMessage = error.message;
        }
      }
      
      set({ 
        _adminSummaryLoading: false, 
        _adminSummaryError: errorMessage
      });
    }
  },
  fetchProjectsForKpis: async () => {
    if(get()._projectsForKpisHydrated) return;
    try {
      const projectsForKpis = await getProjectsForKpis();
      if(Array.isArray(projectsForKpis)) {
        set({ projectsForKpis, _projectsForKpisHydrated: true });
      }
    } catch (error) {
      console.error("Error in fetchProjectsForKpis:", error);
    }
  },
  updateProject: async (project) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projects/${project.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to update project');
      }
      set({_hydrated: false, _adminSummaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
      await get().fetchProjects();
    } catch (error) {
      console.error(error);
    }
  },
  addProject: async (project) => {
    try {
      const { token } = useAuthStore.getState();
      const response = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(project),
      });
      if (!response.ok) {
        throw new Error('Failed to add project');
      }
      const savedProject = await response.json();
      set({_hydrated: false, _adminSummaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
      await get().fetchProjects();
      return savedProject;
    } catch (error) {
      console.error(error);
      return undefined;
    }
  },
  addProjectWithDocuments: async (project, files, categories, onProgress) => {
    // Validate inputs first
    if (!project) {
      throw new Error('Les données du projet sont requises');
    }
    
    if (!Array.isArray(files)) {
      throw new Error('Les fichiers doivent être fournis sous forme de tableau');
    }
    
    if (!Array.isArray(categories)) {
      throw new Error('Les catégories doivent être fournies sous forme de tableau');
    }
    
    if (files.length !== categories.length) {
      throw new Error('Le nombre de fichiers doit correspondre au nombre de catégories');
    }
    
    // Validate each file
    for (const file of files) {
      if (!(file instanceof File)) {
        throw new Error('Tous les éléments du tableau de fichiers doivent être des objets File');
      }
    }

    // Create the upload operation with retry logic
    const uploadOperation = async () => {
      const { token } = useAuthStore.getState();
      
      if (!token) {
        throw new Error('Token d\'authentification manquant. Veuillez vous reconnecter.');
      }
      
      // Convert frontend categories to backend enum values
      const backendCategories = mapCategoriesToBackend(categories);
      
      // Prepare FormData for multipart request using utility function
      const formData = prepareFormData({
        project,
        files,
        categories: backendCategories
      });
      
      // Use XMLHttpRequest for progress tracking if callback is provided
      if (onProgress) {
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          
          // Set up progress tracking
          xhr.upload.addEventListener('progress', (event) => {
            if (event.lengthComputable) {
              const percentage = Math.round((event.loaded / event.total) * 100);
              onProgress({
                loaded: event.loaded,
                total: event.total,
                percentage
              });
            }
          });
          
          // Set up response handlers
          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                const savedProject = JSON.parse(xhr.responseText);
                if (!savedProject || !savedProject.id) {
                  reject(new Error('Réponse du serveur invalide: projet non créé'));
                } else {
                  resolve(savedProject);
                }
              } catch (parseError) {
                reject(new Error('Erreur lors de l\'analyse de la réponse du serveur'));
              }
            } else {
              // Handle error responses
              let errorMessage = 'Échec de la création du projet avec documents';
              
              try {
                const errorData = JSON.parse(xhr.responseText);
                if (errorData.message) {
                  errorMessage = errorData.message;
                } else if (errorData.errors) {
                  const errorMessages = Object.values(errorData.errors).flat();
                  errorMessage = errorMessages.join(', ');
                }
              } catch (parseError) {
                // Use status-based messages
                switch (xhr.status) {
                  case 400:
                    errorMessage = 'Données de projet ou documents invalides';
                    break;
                  case 401:
                    errorMessage = 'Authentification requise. Veuillez vous reconnecter.';
                    break;
                  case 403:
                    errorMessage = 'Vous n\'avez pas les permissions pour créer des projets';
                    break;
                  case 413:
                    errorMessage = 'Un ou plusieurs fichiers sont trop volumineux';
                    break;
                  case 415:
                    errorMessage = 'Type de fichier non supporté';
                    break;
                  case 422:
                    errorMessage = 'Données de validation invalides';
                    break;
                  case 500:
                    errorMessage = 'Erreur serveur lors de la création du projet';
                    break;
                  case 502:
                    errorMessage = 'Erreur de passerelle. Le serveur est temporairement indisponible.';
                    break;
                  case 503:
                    errorMessage = 'Service temporairement indisponible';
                    break;
                  case 504:
                    errorMessage = 'Délai d\'attente dépassé. Veuillez réessayer.';
                    break;
                  default:
                    errorMessage = `Échec de la requête avec le statut ${xhr.status}`;
                }
              }
              
              reject(new Error(errorMessage));
            }
          });
          
          xhr.addEventListener('error', () => {
            reject(new Error('Erreur réseau lors du téléversement'));
          });
          
          xhr.addEventListener('timeout', () => {
            reject(new Error('Délai d\'attente dépassé lors du téléversement. Veuillez réessayer.'));
          });
          
          xhr.addEventListener('abort', () => {
            reject(new Error('Téléversement annulé'));
          });
          
          // Configure and send request
          xhr.open('POST', `${API_URL}/projects/with-documents`);
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
          xhr.timeout = 60000; // 60 second timeout
          xhr.send(formData);
        });
      }
      
      // Fallback to fetch API without progress tracking
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout
      
      try {
        // Make the API request
        const response = await fetch(`${API_URL}/projects/with-documents`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            // Note: Don't set Content-Type header for FormData - browser will set it automatically with boundary
          },
          body: formData,
          signal: controller.signal,
        });
        
        clearTimeout(timeoutId);
        
        // Handle response
        if (!response.ok) {
          let errorMessage = 'Échec de la création du projet avec documents';
          
          // Try to extract error details from response
          try {
            const errorData = await response.json();
            if (errorData.message) {
              errorMessage = errorData.message;
            } else if (errorData.errors) {
              // Handle validation errors
              const errorMessages = Object.values(errorData.errors).flat();
              errorMessage = errorMessages.join(', ');
            }
          } catch (parseError) {
            // If we can't parse the error response, use status-based messages
            switch (response.status) {
              case 400:
                errorMessage = 'Données de projet ou documents invalides';
                break;
              case 401:
                errorMessage = 'Authentification requise. Veuillez vous reconnecter.';
                break;
              case 403:
                errorMessage = 'Vous n\'avez pas les permissions pour créer des projets';
                break;
              case 413:
                errorMessage = 'Un ou plusieurs fichiers sont trop volumineux';
                break;
              case 415:
                errorMessage = 'Type de fichier non supporté';
                break;
              case 422:
                errorMessage = 'Données de validation invalides';
                break;
              case 500:
                errorMessage = 'Erreur serveur lors de la création du projet';
                break;
              case 502:
                errorMessage = 'Erreur de passerelle. Le serveur est temporairement indisponible.';
                break;
              case 503:
                errorMessage = 'Service temporairement indisponible';
                break;
              case 504:
                errorMessage = 'Délai d\'attente dépassé. Veuillez réessayer.';
                break;
              default:
                errorMessage = `Échec de la requête avec le statut ${response.status}`;
            }
          }
          
          throw new Error(errorMessage);
        }
        
        // Parse successful response
        const savedProject = await response.json();
        
        if (!savedProject || !savedProject.id) {
          throw new Error('Réponse du serveur invalide: projet non créé');
        }
        
        return savedProject;
        
      } catch (error) {
        clearTimeout(timeoutId);
        
        // Handle AbortError (timeout)
        if (error instanceof Error && error.name === 'AbortError') {
          throw new Error('Délai d\'attente dépassé lors du téléversement. Veuillez réessayer.');
        }
        
        // Re-throw other errors
        throw error;
      }
    };

    try {
      // Execute the upload operation with retry logic
      const savedProject = await retryWithBackoff(uploadOperation, {
        ...DEFAULT_RETRY_CONFIG,
        maxAttempts: 3, // Limit retries for file uploads
        baseDelay: 2000, // Start with 2 seconds
        maxDelay: 15000 // Max 15 seconds between retries
      });
      
      // Force re-fetch for all datasets to ensure consistency
      set({
        _hydrated: false, 
        _adminSummaryHydrated: false, 
        _recentHistoryHydrated: false, 
        _projectsForKpisHydrated: false
      });
      
      // Refresh projects data
      await get().fetchProjects();
      
      return savedProject;
      
    } catch (error) {
      console.error('Error in addProjectWithDocuments:', error);
      
      // Categorize the error for better user experience
      const errorDetails = categorizeError(error);
      
      // Create a more user-friendly error message
      let enhancedMessage = errorDetails.userMessage;
      
      // Add context for file upload errors
      if (files.length > 0) {
        const totalSize = files.reduce((sum, file) => sum + file.size, 0);
        const totalSizeMB = Math.round(totalSize / (1024 * 1024));
        
        if (totalSizeMB > 50) {
          enhancedMessage += ` (Taille totale: ${totalSizeMB}MB - considérez réduire le nombre de fichiers)`;
        } else if (files.length > 10) {
          enhancedMessage += ` (${files.length} fichiers - considérez téléverser par lots plus petits)`;
        }
      }
      
      // Throw enhanced error
      const enhancedError = new Error(enhancedMessage);
      enhancedError.name = errorDetails.code;
      throw enhancedError;
    }
  },
  reset: () => set(initialState),
}));
