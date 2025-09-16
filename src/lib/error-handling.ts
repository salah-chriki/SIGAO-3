/**
 * Error handling utilities for document upload, project creation, and permission errors
 */

export interface ErrorDetails {
  code: string;
  message: string;
  userMessage: string;
  retryable: boolean;
  field?: string;
}

/**
 * Ownership-specific error interface for document permission errors
 */
export interface OwnershipError {
  type: 'ownership' | 'authentication' | 'admin_required' | 'general';
  message: string;
  documentId?: string;
  documentName?: string;
  userMessage: string;
  code: string;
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
    
    // Permission errors - enhanced for document ownership
    if (message.includes('403') || message.includes('forbidden')) {
      // Check for specific ownership error codes
      if (message.includes('document_ownership_required') || message.includes('ownership')) {
        return {
          code: 'DOCUMENT_OWNERSHIP_REQUIRED',
          message: error.message,
          userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.',
          retryable: false
        };
      }
      
      if (message.includes('admin_privileges_required') || message.includes('admin')) {
        return {
          code: 'ADMIN_PRIVILEGES_REQUIRED',
          message: error.message,
          userMessage: 'Cette action nécessite des privilèges d\'administrateur.',
          retryable: false
        };
      }
      
      // Generic permission error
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

/**
 * Maps API error responses to ownership-specific error objects
 */
export function mapToOwnershipError(errorResponse: any, documentId?: string, documentName?: string): OwnershipError {
  const status = errorResponse?.status || 403;
  const code = errorResponse?.code || errorResponse?.error?.code || 'UNKNOWN_PERMISSION_ERROR';
  const message = errorResponse?.message || errorResponse?.error?.message || 'Permission denied';
  
  // Map specific error codes to user-friendly messages
  switch (code) {
    case 'DOCUMENT_OWNERSHIP_REQUIRED':
      return {
        type: 'ownership',
        code,
        message,
        documentId,
        documentName,
        userMessage: documentName 
          ? `Vous ne pouvez modifier que les documents que vous avez téléchargés. Le document "${documentName}" appartient à un autre utilisateur.`
          : 'Vous ne pouvez modifier que les documents que vous avez téléchargés.'
      };
      
    case 'ADMIN_PRIVILEGES_REQUIRED':
      return {
        type: 'admin_required',
        code,
        message,
        documentId,
        documentName,
        userMessage: 'Cette action nécessite des privilèges d\'administrateur.'
      };
      
    case 'AUTHENTICATION_REQUIRED':
    case 'TOKEN_EXPIRED':
    case 'INVALID_TOKEN':
      return {
        type: 'authentication',
        code,
        message,
        documentId,
        documentName,
        userMessage: 'Votre session a expiré. Veuillez vous reconnecter pour continuer.'
      };
      
    default:
      // Handle HTTP 403 without specific code
      if (status === 403) {
        return {
          type: 'ownership',
          code: 'DOCUMENT_OWNERSHIP_REQUIRED',
          message,
          documentId,
          documentName,
          userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.'
        };
      }
      
      return {
        type: 'general',
        code,
        message,
        documentId,
        documentName,
        userMessage: 'Une erreur de permission est survenue. Veuillez réessayer ou contacter l\'administrateur.'
      };
  }
}

/**
 * Creates user-friendly error messages for bulk operations with mixed permissions
 */
export function formatBulkPermissionErrors(
  totalDocuments: number,
  successfulDocuments: number,
  failedDocuments: { documentId: string; documentName?: string; error: OwnershipError }[]
): string {
  if (failedDocuments.length === 0) {
    return `${successfulDocuments} document(s) traité(s) avec succès.`;
  }
  
  if (successfulDocuments === 0) {
    if (failedDocuments.length === 1) {
      return failedDocuments[0].error.userMessage;
    }
    return `Aucun document n'a pu être traité. ${failedDocuments.length} document(s) nécessitent des permissions de propriétaire.`;
  }
  
  // Mixed results
  const ownershipErrors = failedDocuments.filter(f => f.error.type === 'ownership').length;
  const adminErrors = failedDocuments.filter(f => f.error.type === 'admin_required').length;
  const authErrors = failedDocuments.filter(f => f.error.type === 'authentication').length;
  
  let message = `${successfulDocuments} sur ${totalDocuments} document(s) traité(s). `;
  
  if (ownershipErrors > 0) {
    message += `${ownershipErrors} document(s) nécessitent des permissions de propriétaire. `;
  }
  
  if (adminErrors > 0) {
    message += `${adminErrors} document(s) nécessitent des privilèges d'administrateur. `;
  }
  
  if (authErrors > 0) {
    message += `${authErrors} document(s) nécessitent une authentification. `;
  }
  
  return message.trim();
}

/**
 * Determines if an error should trigger a permission error handler
 */
export function isPermissionError(error: any): boolean {
  if (!error) return false;
  
  // Check for HTTP 403 status
  if (error.status === 403 || error.response?.status === 403) {
    return true;
  }
  
  // Check for permission-related error codes
  const code = error.code || error.response?.data?.code || '';
  const permissionCodes = [
    'DOCUMENT_OWNERSHIP_REQUIRED',
    'ADMIN_PRIVILEGES_REQUIRED',
    'PERMISSION_DENIED',
    'ACCESS_FORBIDDEN'
  ];
  
  return permissionCodes.includes(code);
}

/**
 * Extracts document information from error context for better error messages
 */
export function extractDocumentInfoFromError(error: any): { documentId?: string; documentName?: string } {
  const documentId = error.documentId || error.response?.data?.documentId || error.context?.documentId;
  const documentName = error.documentName || error.response?.data?.documentName || error.context?.documentName;
  
  return { documentId, documentName };
}