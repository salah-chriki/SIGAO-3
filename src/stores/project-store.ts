import { Project, ProjectSummary, transformAndValidateProjectSummaryArray, ProjectKpis, HistoryEvent } from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import { getProjects, getProjectsSummary, getProjectsForKpis, getRecentHistory, getProjectActors } from '@/lib/data';
import { useAuthStore } from './auth-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import type { DocumentCategory, User } from '@/lib/types';
import { retryWithBackoff, categorizeError, DEFAULT_RETRY_CONFIG } from '@/lib/error-handling';
import { prepareFormData } from '@/lib/form-data-utils';
import { fetchFromApi } from '@/lib/api';

const API_URL = getApiBaseUrl();

interface ProjectState {
  projects: Project[];
  summaryProjects: ProjectSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  projectActors: User[];
  _projectActorsId: string | null; // Track which projectId actors are for
  fetchProjects: () => Promise<void>;
  fetchSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  addProject: (project: Project) => Promise<Project | undefined>;
  /**
   * Fetch actors (users with access) for a given project
   * Only fetches if projectId changed or not yet hydrated
   */
  fetchProjectActors: (projectId: string) => Promise<any[]>;
   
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
  _summaryHydrated: boolean;
  _summaryLoading: boolean;
  _summaryError: string | null;
  _recentHistoryHydrated: boolean;
  _projectsForKpisHydrated: boolean;
  _projectActorsHydrated: boolean;
}

const initialState: Pick<ProjectState, 'projects' | 'projectsForKpis' | 'summaryProjects' | 'recentHistory' | 'projectActors' | '_projectActorsId' | '_hydrated' | '_summaryHydrated' | '_summaryLoading' | '_summaryError' | '_recentHistoryHydrated' | '_projectsForKpisHydrated' | '_projectActorsHydrated'> = {
  projects: [] as Project[],
  summaryProjects: [] as ProjectSummary[],
  projectsForKpis: [],
  recentHistory: [],
  projectActors: [],
  _projectActorsId: null,
  _hydrated: false,
  _summaryHydrated: false,
  _summaryLoading: false,
  _summaryError: null,
  _recentHistoryHydrated: false,
  _projectsForKpisHydrated: false,
  _projectActorsHydrated: false,
};

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialState,
  fetchProjectActors: async (projectId: string) => {
    try {
      const state = get();
      // If already hydrated for the same projectId, return cached actors
      if (state._projectActorsHydrated && state._projectActorsId === projectId) {
        return state.projectActors;
      }

      // Otherwise fetch and update cache for this projectId
      const actors = await getProjectActors(projectId);
      set({ projectActors: actors || [], _projectActorsHydrated: true, _projectActorsId: projectId });
      return actors || [];
    } catch (error) {
      console.error('Error fetching project actors:', error);
      return [];
    }
  },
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
  fetchSummary: async () => {
    if(get()._summaryHydrated) return;
    
    set({ _summaryLoading: true, _summaryError: null });
    
    try {
      const rawData = await getProjectsSummary();
      
      // Transform and validate the data
      const summaryProjects = transformAndValidateProjectSummaryArray(rawData);
      
      set({
        summaryProjects,
        _summaryHydrated: true,
        _summaryLoading: false,
        _summaryError: null
      });
    } catch (error) {
      console.error("Error in fetchSummary:", error);
      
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
        _summaryLoading: false,
        _summaryError: errorMessage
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
      await fetchFromApi(`projects/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify(project),
      });
      set({_hydrated: false, _summaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
      await get().fetchProjects();
    } catch (error) {
      console.error(error);
      throw error;
    }
  },
  addProject: async (project) => {
    try {
      const savedProject = await fetchFromApi<Project>(`projects`, {
        method: 'POST',
        body: JSON.stringify(project),
      });
      set({_hydrated: false, _summaryHydrated: false, _recentHistoryHydrated: false, _projectsForKpisHydrated: false}); // force re-fetch for all datasets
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
                    errorMessage = 'Les données du projet ou des documents ne sont pas valides. Veuillez vérifier les informations saisies.';
                    break;
                  case 401:
                    errorMessage = 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
                    break;
                  case 403:
                    errorMessage = 'Vous n\'avez pas les autorisations nécessaires pour créer des projets.';
                    break;
                  case 413:
                    errorMessage = 'Un ou plusieurs fichiers sont trop volumineux. Veuillez réduire la taille des fichiers.';
                    break;
                  case 415:
                    errorMessage = 'Type de fichier non pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.';
                    break;
                  case 422:
                    errorMessage = 'Les données de validation ne sont pas valides. Veuillez vérifier les informations saisies.';
                    break;
                  case 500:
                    errorMessage = 'Une erreur est survenue sur le serveur lors de la création du projet. Veuillez réessayer.';
                    break;
                  case 502:
                    errorMessage = 'Erreur de passerelle. Le serveur est temporairement indisponible. Veuillez réessayer plus tard.';
                    break;
                  case 503:
                    errorMessage = 'Le service est temporairement indisponible. Veuillez réessayer dans quelques minutes.';
                    break;
                  case 504:
                    errorMessage = 'Le serveur met trop de temps à répondre. Veuillez réessayer dans quelques instants.';
                    break;
                  default:
                    errorMessage = 'Une erreur est survenue lors de la création du projet. Veuillez réessayer.';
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
                errorMessage = 'Les données du projet ou des documents ne sont pas valides. Veuillez vérifier les informations saisies.';
                break;
              case 401:
                errorMessage = 'Votre session a expiré. Veuillez vous reconnecter pour continuer.';
                break;
              case 403:
                errorMessage = 'Vous n\'avez pas les autorisations nécessaires pour créer des projets.';
                break;
              case 413:
                errorMessage = 'Un ou plusieurs fichiers sont trop volumineux. Veuillez réduire la taille des fichiers.';
                break;
              case 415:
                errorMessage = 'Type de fichier non pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.';
                break;
              case 422:
                errorMessage = 'Les données de validation ne sont pas valides. Veuillez vérifier les informations saisies.';
                break;
              case 500:
                errorMessage = 'Une erreur est survenue sur le serveur lors de la création du projet. Veuillez réessayer.';
                break;
              case 502:
                errorMessage = 'Erreur de passerelle. Le serveur est temporairement indisponible. Veuillez réessayer plus tard.';
                break;
              case 503:
                errorMessage = 'Le service est temporairement indisponible. Veuillez réessayer dans quelques minutes.';
                break;
              case 504:
                errorMessage = 'Le serveur met trop de temps à répondre. Veuillez réessayer dans quelques instants.';
                break;
              default:
                errorMessage = 'Une erreur est survenue lors de la création du projet. Veuillez réessayer.';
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
        _summaryHydrated: false, 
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
          enhancedMessage += ` (Taille totale : ${totalSizeMB} Mo - veuillez réduire le nombre de fichiers)`;
        } else if (files.length > 10) {
          enhancedMessage += ` (${files.length} fichiers - veuillez téléverser par lots plus petits)`;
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
