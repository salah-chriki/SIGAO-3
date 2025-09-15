/**
 * Error handling utilities for document upload and project creation
 */

export interface ErrorDetails {
  code: string;
  message: string;
  userMessage: string;
  retryable: boolean;
  field?: string;
}

export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
}

export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 10000, // 10 seconds
  backoffMultiplier: 2
};

/**
 * Categorizes errors and provides user-friendly messages
 */
export function categorizeError(error: unknown): ErrorDetails {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    
    // Network errors
    if (message.includes('failed to fetch') || message.includes('network error')) {
      return {
        code: 'NETWORK_ERROR',
        message: error.message,
        userMessage: 'Impossible de se connecter au serveur. Vérifiez votre connexion internet et réessayez.',
        retryable: true
      };
    }
    
    // Timeout errors
    if (message.includes('timeout') || message.includes('aborted')) {
      return {
        code: 'TIMEOUT_ERROR',
        message: error.message,
        userMessage: 'La requête prend trop de temps. Veuillez réessayer dans quelques instants.',
        retryable: true
      };
    }
    
    // Authentication errors
    if (message.includes('401') || message.includes('unauthorized')) {
      return {
        code: 'AUTH_ERROR',
        message: error.message,
        userMessage: 'Votre session a expiré. Veuillez vous reconnecter pour continuer.',
        retryable: false
      };
    }
    
    // Permission errors
    if (message.includes('403') || message.includes('forbidden')) {
      return {
        code: 'PERMISSION_ERROR',
        message: error.message,
        userMessage: 'Vous n\'avez pas les autorisations nécessaires pour effectuer cette action.',
        retryable: false
      };
    }
    
    // File size errors
    if (message.includes('413') || message.includes('too large') || message.includes('file size')) {
      return {
        code: 'FILE_SIZE_ERROR',
        message: error.message,
        userMessage: 'Un ou plusieurs fichiers sont trop volumineux. La taille maximale autorisée est de 10 Mo par fichier.',
        retryable: false
      };
    }
    
    // File type errors
    if (message.includes('415') || message.includes('unsupported') || message.includes('file type')) {
      return {
        code: 'FILE_TYPE_ERROR',
        message: error.message,
        userMessage: 'Type de fichier non pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.',
        retryable: false
      };
    }
    
    // Validation errors
    if (message.includes('400') || message.includes('validation') || message.includes('invalid')) {
      return {
        code: 'VALIDATION_ERROR',
        message: error.message,
        userMessage: 'Les informations fournies ne sont pas valides. Veuillez vérifier les données saisies.',
        retryable: false
      };
    }
    
    // Server errors
    if (message.includes('500') || message.includes('internal server error')) {
      return {
        code: 'SERVER_ERROR',
        message: error.message,
        userMessage: 'Une erreur est survenue sur le serveur. Notre équipe technique a été notifiée. Veuillez réessayer dans quelques instants.',
        retryable: true
      };
    }
    
    // Service unavailable
    if (message.includes('503') || message.includes('service unavailable')) {
      return {
        code: 'SERVICE_UNAVAILABLE',
        message: error.message,
        userMessage: 'Le service est temporairement indisponible. Veuillez réessayer dans quelques minutes.',
        retryable: true
      };
    }
    
    // Generic error with specific message
    return {
      code: 'UNKNOWN_ERROR',
      message: error.message,
      userMessage: error.message || 'Une erreur inattendue est survenue. Veuillez réessayer.',
      retryable: false
    };
  }
  
  // Non-Error objects
  return {
    code: 'UNKNOWN_ERROR',
    message: String(error),
    userMessage: 'Une erreur inattendue est survenue. Veuillez réessayer.',
    retryable: false
  };
}

/**
 * Implements exponential backoff retry logic
 */
export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): Promise<T> {
  let lastError: unknown;
  
  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      
      const errorDetails = categorizeError(error);
      
      // Don't retry if error is not retryable
      if (!errorDetails.retryable) {
        throw error;
      }
      
      // Don't retry on last attempt
      if (attempt === config.maxAttempts) {
        throw error;
      }
      
      // Calculate delay with exponential backoff
      const delay = Math.min(
        config.baseDelay * Math.pow(config.backoffMultiplier, attempt - 1),
        config.maxDelay
      );
      
      // Add some jitter to prevent thundering herd
      const jitteredDelay = delay + Math.random() * 1000;
      
      console.warn(`Attempt ${attempt} failed, retrying in ${Math.round(jitteredDelay)}ms:`, errorDetails.message);
      
      await new Promise(resolve => setTimeout(resolve, jitteredDelay));
    }
  }
  
  throw lastError;
}

/**
 * Validates file before upload
 */
export function validateFile(file: File): ErrorDetails | null {
  const MAX_SIZE_MB = 10;
  const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024;
  const ACCEPTED_MIME_TYPES = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ];
  
  // Check file size
  if (file.size > MAX_SIZE_BYTES) {
    return {
      code: 'FILE_SIZE_ERROR',
      message: `File ${file.name} exceeds maximum size`,
      userMessage: `Le fichier "${file.name}" est trop volumineux. La taille maximale autorisée est de ${MAX_SIZE_MB} Mo.`,
      retryable: false,
      field: 'file_size'
    };
  }
  
  // Check file type
  if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
    return {
      code: 'FILE_TYPE_ERROR',
      message: `File ${file.name} has unsupported type: ${file.type}`,
      userMessage: `Le fichier "${file.name}" n'est pas pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.`,
      retryable: false,
      field: 'file_type'
    };
  }
  
  return null;
}

/**
 * Validates multiple files
 */
export function validateFiles(files: File[], existingFileNames: string[] = []): ErrorDetails[] {
  const errors: ErrorDetails[] = [];
  const fileNames = new Set(existingFileNames);
  
  for (const file of files) {
    // Check for duplicates
    if (fileNames.has(file.name)) {
      errors.push({
        code: 'DUPLICATE_FILE',
        message: `Duplicate file: ${file.name}`,
        userMessage: `Le fichier "${file.name}" a déjà été ajouté. Veuillez choisir un autre fichier.`,
        retryable: false,
        field: 'duplicate'
      });
      continue;
    }
    
    // Validate individual file
    const fileError = validateFile(file);
    if (fileError) {
      errors.push(fileError);
      continue;
    }
    
    fileNames.add(file.name);
  }
  
  return errors;
}

/**
 * Creates a user-friendly error message from multiple errors
 */
export function formatMultipleErrors(errors: ErrorDetails[]): string {
  if (errors.length === 0) return '';
  if (errors.length === 1) return errors[0].userMessage;
  
  const errorsByType = errors.reduce((acc, error) => {
    if (!acc[error.code]) acc[error.code] = [];
    acc[error.code].push(error);
    return acc;
  }, {} as Record<string, ErrorDetails[]>);
  
  const messages: string[] = [];
  
  Object.entries(errorsByType).forEach(([code, errorList]) => {
    if (errorList.length === 1) {
      messages.push(errorList[0].userMessage);
    } else {
      // Group similar errors
      switch (code) {
        case 'FILE_SIZE_ERROR':
          messages.push(`${errorList.length} fichiers dépassent la taille maximale autorisée de 10 Mo.`);
          break;
        case 'FILE_TYPE_ERROR':
          messages.push(`${errorList.length} fichiers ne sont pas dans un format pris en charge.`);
          break;
        case 'DUPLICATE_FILE':
          messages.push(`${errorList.length} fichiers sont des doublons.`);
          break;
        default:
          messages.push(`${errorList.length} erreurs de type ${code} sont survenues.`);
      }
    }
  });
  
  return messages.join(' ');
}