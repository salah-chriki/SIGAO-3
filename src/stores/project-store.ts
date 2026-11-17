import {
  Project,
  ProjectSummary,
  transformAndValidateProjectSummaryArray,
  ProjectKpis,
  HistoryEvent,
} from '@/models/project';
import { create } from 'zustand';
import { getApiBaseUrl } from '@/lib/api-config';
import {
  getProjects,
  getProjectsSummary,
  getProjectsForKpis,
  getRecentHistory,
  getProjectActors,
  getProjectInScope,
} from '@/lib/data';
import { useAuthStore } from './auth-store';
import { mapCategoriesToBackend } from '@/lib/document-category-mapping';
import type { DocumentCategory, User } from '@/lib/types';
import { categorizeError } from '@/lib/error-handling';
import { prepareFormData } from '@/lib/form-data-utils';
import { mutateApi } from '@/lib/api';
import { invalidateAlerts } from './alert-store';
import { ApiError, unwrap } from '@/lib/api-error';
import { logger } from '@/lib/logger';

const API_URL = getApiBaseUrl();

/** Helper to extract user-friendly error message from HTTP response */
async function getErrorMessageFromResponse(response: Response): Promise<string> {
  let errorMessage = 'Échec de la création du projet avec documents';

  try {
    const errorData = await response.json();
    if (errorData.message) {
      errorMessage = errorData.message;
    } else if (errorData.errors) {
      const errorMessages = Object.values(errorData.errors).flat();
      errorMessage = (errorMessages as string[]).join(', ');
    }
  } catch {
    switch (response.status) {
      case 400:
        errorMessage = 'Les données du projet ou des documents ne sont pas valides.';
        break;
      case 401:
        errorMessage = 'Votre session a expiré. Veuillez vous reconnecter.';
        break;
      case 403:
        errorMessage = 'Vous n’avez pas les autorisations nécessaires.';
        break;
      case 413:
        errorMessage = 'Un ou plusieurs fichiers sont trop volumineux.';
        break;
      case 415:
        errorMessage = 'Type de fichier non pris en charge.';
        break;
      case 500:
        errorMessage = 'Une erreur serveur est survenue. Veuillez réessayer.';
        break;
      default:
        errorMessage = 'Une erreur est survenue. Veuillez réessayer.';
    }
  }

  return errorMessage;
}

interface ProjectState {
  projects: Project[];
  summaryProjects: ProjectSummary[];
  projectsForKpis: ProjectKpis[];
  recentHistory: HistoryEvent[];
  projectActors: User[];
  _projectActorsId: string | null; // Track which projectId actors are for
  // `preloaded` lets the batched session start-up hand in data it already fetched (perf/adr/0001)
  fetchProjects: (preloaded?: Promise<Project[]>) => Promise<void>;
  fetchSummary: () => Promise<void>;
  fetchProjectsForKpis: () => Promise<void>;
  fetchRecentHistory: () => Promise<void>;
  updateProject: (project: Project) => Promise<void>;
  /**
   * perf/adr/0002 step 3: the detail page's project, from GET /projects/{id}/full instead of the
   * full list. `detail` is the last result for `detail.id`; it is replaced only when a newer one for the id still
   * open arrives, so a re-fetch after a mutation keeps the view mounted.
   */
  detail: { id: string; project?: Project; status?: 403 | 404 | 'error' } | null;
  _detailRequestedId: string | null;
  fetchProjectDetail: (id: string) => Promise<void>;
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
   * @returns Promise resolving to created Project or undefined on failure
   */
  addProjectWithDocuments: (
    project: Project,
    files: File[],
    categories: DocumentCategory[]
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

const initialState: Pick<
  ProjectState,
  | 'detail'
  | '_detailRequestedId'
  | 'projects'
  | 'projectsForKpis'
  | 'summaryProjects'
  | 'recentHistory'
  | 'projectActors'
  | '_projectActorsId'
  | '_hydrated'
  | '_summaryHydrated'
  | '_summaryLoading'
  | '_summaryError'
  | '_recentHistoryHydrated'
  | '_projectsForKpisHydrated'
  | '_projectActorsHydrated'
> = {
  detail: null,
  _detailRequestedId: null,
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

// The full list request in flight, so a page that asks for it while the session start-up is still loading it
// waits for that request instead of starting a second one
let projectsRequest: Promise<void> | null = null;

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
      // Passed on: the actors table says it failed (an empty list read « Aucun acteur identifié »)
      logger.error('Error fetching project actors:', error);
      throw error;
    }
  },
  fetchRecentHistory: async () => {
    if (get()._recentHistoryHydrated) return;
    try {
      const recentHistory = await getRecentHistory();
      set({ recentHistory, _recentHistoryHydrated: true });
    } catch (error) {
      logger.error('Error in fetchRecentHistory:', error);
    }
  },
  fetchProjects: async preloaded => {
    if (get()._hydrated) return;
    if (projectsRequest) return projectsRequest;
    projectsRequest = (async () => {
      try {
        const projects = await (preloaded ?? getProjects());
        if (Array.isArray(projects)) {
          set({ projects, _hydrated: true });
        }
      } catch (error) {
        logger.error('Error in fetchProjects:', error);
      } finally {
        projectsRequest = null;
      }
    })();
    return projectsRequest;
  },
  fetchSummary: async () => {
    if (get()._summaryHydrated) return;

    set({ _summaryLoading: true, _summaryError: null });

    try {
      const rawData = await getProjectsSummary();

      // Transform and validate the data
      const summaryProjects = transformAndValidateProjectSummaryArray(rawData);

      set({
        summaryProjects,
        _summaryHydrated: true,
        _summaryLoading: false,
        _summaryError: null,
      });
    } catch (error) {
      logger.error('Error in fetchSummary:', error);

      let errorMessage = 'Une erreur inattendue est survenue';

      if (error instanceof Error) {
        if (error.message.includes('fetch')) {
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez votre connexion internet.';
        } else if (error.message.includes('401') || error.message.includes('Unauthorized')) {
          errorMessage = 'Votre session a expiré. Veuillez vous reconnecter.';
        } else if (error.message.includes('403') || error.message.includes('Forbidden')) {
          errorMessage = 'Vous n’avez pas les permissions nécessaires pour accéder à ces données.';
        } else if (error.message.includes('404') || error.message.includes('Not Found')) {
          errorMessage = 'Le service demandé n’est pas disponible.';
        } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
          errorMessage = 'Une erreur serveur est survenue. Veuillez réessayer plus tard.';
        } else {
          errorMessage = error.message;
        }
      }

      set({
        _summaryLoading: false,
        _summaryError: errorMessage,
      });
    }
  },
  fetchProjectsForKpis: async () => {
    if (get()._projectsForKpisHydrated) return;
    try {
      const projectsForKpis = await getProjectsForKpis();
      if (Array.isArray(projectsForKpis)) {
        set({ projectsForKpis, _projectsForKpisHydrated: true });
      }
    } catch (error) {
      logger.error('Error in fetchProjectsForKpis:', error);
    }
  },
  fetchProjectDetail: async id => {
    set({ _detailRequestedId: id });
    let result: NonNullable<ProjectState['detail']>;
    try {
      const r = await getProjectInScope<Project>(id);
      result = 'project' in r ? { id, project: r.project } : { id, status: r.status };
    } catch (error) {
      logger.error('Error in fetchProjectDetail:', error);
      result = { id, status: 'error' };
    }
    if (get()._detailRequestedId !== id) return; // the user has moved on to another project
    if (result.status === 'error' && get().detail?.id === id && get().detail?.project) return; // keep what is shown
    const fresh = result.project;
    // Keep the list's copy of this project as fresh as the detail, for pages that read the list next
    set(state => ({
      detail: result,
      projects: fresh ? state.projects.map(p => (p.id === id ? fresh : p)) : state.projects,
    }));
  },
  updateProject: async project => {
    try {
      // The version sent is the one this session last read for the dossier (the open detail, refreshed after each of
      // its own saves), so two saves in a row from the same screen both pass, while a save over someone else's
      // change is refused by the API (409) instead of overwriting it.
      const open = get().detail;
      const rowVersion = (open && open.id === project.id ? open.project?.rowVersion : undefined) ?? project.rowVersion;
      unwrap(
        await mutateApi(`projects/${project.id}`, { method: 'PATCH', body: JSON.stringify({ ...project, rowVersion }) })
      );
      invalidateAlerts(); // the dossier moved: whose turn it is, deadlines and pieces may have changed
      // perf/adr/0002 step 3: re-read the saved project for the detail page; every other dataset, the full
      // list included, is re-fetched by the next page that reads it
      set({
        _hydrated: false,
        _summaryHydrated: false,
        _recentHistoryHydrated: false,
        _projectsForKpisHydrated: false,
      });
      if (project.id) await get().fetchProjectDetail(project.id);
    } catch (error) {
      logger.error(error);
      // Refused because the dossier changed in the meantime: show its current state under the message
      if (error instanceof ApiError && error.status === 409 && project.id) {
        invalidateAlerts();
        await get().fetchProjectDetail(project.id);
      }
      throw error;
    }
  },
  addProject: async project => {
    try {
      const savedProject = unwrap(
        await mutateApi<Project>(`projects`, { method: 'POST', body: JSON.stringify(project) })
      );
      invalidateAlerts();
      set({
        _hydrated: false,
        _summaryHydrated: false,
        _recentHistoryHydrated: false,
        _projectsForKpisHydrated: false,
      }); // every dataset is stale: the pages that read the full list reload it themselves (useProjectsDataset)
      // Not re-read here: the creation waited for the whole list (10 MB, 12 s for an Admin of 5,000 dossiers) before
      // the form could move on to the new dossier
      return savedProject;
    } catch (error) {
      // re-thrown with the server's reason: returning undefined made the page say only "la sauvegarde a échoué"
      logger.error(error);
      throw error;
    }
  },
  addProjectWithDocuments: async (project, files, categories) => {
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
        throw new Error('Token d’authentification manquant. Veuillez vous reconnecter.');
      }

      // Convert frontend categories to backend enum values
      const backendCategories = mapCategoriesToBackend(categories);

      // Prepare FormData for multipart request using utility function
      const formData = prepareFormData({
        project,
        files,
        categories: backendCategories,
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout

      try {
        const response = await fetch(`${API_URL}/projects/with-documents`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorMessage = await getErrorMessageFromResponse(response);
          throw new Error(errorMessage);
        }

        const savedProject = await response.json();

        if (!savedProject || !savedProject.id) {
          throw new Error('Réponse du serveur invalide: projet non créé');
        }

        return savedProject;
      } catch (error) {
        clearTimeout(timeoutId);

        if (error instanceof Error && error.name === 'AbortError') {
          throw new Error('Délai d’attente dépassé lors du téléversement. Veuillez réessayer.');
        }

        throw error;
      }
    };

    try {
      // Sent once. A creation is not safe to repeat: when the connection drops after the API has saved the dossier
      // (the answer is lost, not the request), an automatic retry created the same dossier a second time. On a
      // network failure the user is told, checks the list, and decides.
      const savedProject = await uploadOperation();

      // Every dataset is stale; the pages that read the full list reload it themselves (as in addProject)
      invalidateAlerts();
      set({
        _hydrated: false,
        _summaryHydrated: false,
        _recentHistoryHydrated: false,
        _projectsForKpisHydrated: false,
      });

      return savedProject;
    } catch (error) {
      logger.error('Error in addProjectWithDocuments:', error);

      const errorDetails = categorizeError(error);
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

      const enhancedError = new Error(enhancedMessage);
      enhancedError.name = errorDetails.code;
      throw enhancedError;
    }
  },
  reset: () => set(initialState),
}));
