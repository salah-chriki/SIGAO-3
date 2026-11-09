/**
 * Error dictionary for consistent French error messages across the application
 * Centralized source of truth for all user-facing error messages
 */

// Network errors
export const NETWORK_ERRORS = {
  CONNECTION_FAILED: {
    code: 'CONNECTION_FAILED',
    message: 'Impossible de se connecter au serveur. Veuillez vérifier votre connexion internet.',
    userMessage: 'Impossible de se connecter au serveur. Veuillez vérifier votre connexion internet.',
    retryable: true,
  },
  TIMEOUT: {
    code: 'TIMEOUT',
    message: 'La requête prend trop de temps. Veuillez réessayer dans quelques instants.',
    userMessage: 'La requête prend trop de temps. Veuillez réessayer dans quelques instants.',
    retryable: true,
  },
  SERVER_UNREACHABLE: {
    code: 'SERVER_UNREACHABLE',
    message: 'Le serveur est inaccessible. Veuillez réessayer plus tard.',
    userMessage: 'Le serveur est inaccessible. Veuillez réessayer plus tard.',
    retryable: true,
  },
} as const;

// Authentication errors
export const AUTH_ERRORS = {
  SESSION_EXPIRED: {
    code: 'SESSION_EXPIRED',
    message: 'Votre session a expiré. Veuillez vous reconnecter pour continuer.',
    userMessage: 'Votre session a expiré. Veuillez vous reconnecter pour continuer.',
    retryable: false,
  },
  INVALID_CREDENTIALS: {
    code: 'INVALID_CREDENTIALS',
    message: 'Identifiants invalides. Veuillez vérifier votre email et mot de passe.',
    userMessage: 'Identifiants invalides. Veuillez vérifier votre email et mot de passe.',
    retryable: false,
  },
  ACCOUNT_LOCKED: {
    code: 'ACCOUNT_LOCKED',
    message: "Votre compte est verrouillé. Veuillez contacter l’administrateur.",
    userMessage: "Votre compte est verrouillé. Veuillez contacter l’administrateur.",
    retryable: false,
  },
  PASSWORD_EXPIRED: {
    code: 'PASSWORD_EXPIRED',
    message: 'Votre mot de passe a expiré. Veuillez le renouveler.',
    userMessage: 'Votre mot de passe a expiré. Veuillez le renouveler.',
    retryable: false,
  },
} as const;

// Permission errors
export const PERMISSION_ERRORS = {
  INSUFFICIENT_PRIVILEGES: {
    code: 'INSUFFICIENT_PRIVILEGES',
    message: "Vous n’avez pas les autorisations nécessaires pour effectuer cette action.",
    userMessage: "Vous n’avez pas les autorisations nécessaires pour effectuer cette action.",
    retryable: false,
  },
  DOCUMENT_OWNERSHIP_REQUIRED: {
    code: 'DOCUMENT_OWNERSHIP_REQUIRED',
    message: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.',
    userMessage: 'Vous ne pouvez modifier que les documents que vous avez téléchargés.',
    retryable: false,
  },
  ADMIN_PRIVILEGES_REQUIRED: {
    code: 'ADMIN_PRIVILEGES_REQUIRED',
    message: "Cette action nécessite des privilèges d’administrateur.",
    userMessage: "Cette action nécessite des privilèges d’administrateur.",
    retryable: false,
  },
} as const;

// Validation errors
export const VALIDATION_ERRORS = {
  INVALID_INPUT: {
    code: 'INVALID_INPUT',
    message: 'Les informations fournies ne sont pas valides. Veuillez vérifier les données saisies.',
    userMessage: 'Les informations fournies ne sont pas valides. Veuillez vérifier les données saisies.',
    retryable: false,
  },
  REQUIRED_FIELD: {
    code: 'REQUIRED_FIELD',
    message: 'Ce champ est obligatoire.',
    userMessage: 'Ce champ est obligatoire.',
    retryable: false,
  },
  INVALID_FORMAT: {
    code: 'INVALID_FORMAT',
    message: "Le format saisi n’est pas valide.",
    userMessage: "Le format saisi n’est pas valide.",
    retryable: false,
  },
  CURRENT_PASSWORD_INCORRECT: {
    code: 'CURRENT_PASSWORD_INCORRECT',
    message: 'Le mot de passe actuel est incorrect.',
    userMessage: 'Le mot de passe actuel est incorrect.',
    retryable: false,
  },
  NEW_PASSWORD_SAME_AS_CURRENT: {
    code: 'NEW_PASSWORD_SAME_AS_CURRENT',
    message: "Le nouveau mot de passe doit être différent de l’ancien.",
    userMessage: "Le nouveau mot de passe doit être différent de l’ancien.",
    retryable: false,
  },
} as const;

// File errors
export const FILE_ERRORS = {
  FILE_TOO_LARGE: {
    code: 'FILE_TOO_LARGE',
    message: 'Le fichier est trop volumineux. La taille maximale autorisée est de 10 Mo.',
    userMessage: 'Le fichier est trop volumineux. La taille maximale autorisée est de 10 Mo.',
    retryable: false,
  },
  UNSUPPORTED_FILE_TYPE: {
    code: 'UNSUPPORTED_FILE_TYPE',
    message: 'Type de fichier non pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.',
    userMessage: 'Type de fichier non pris en charge. Formats acceptés : PDF, DOC, DOCX, XLS, XLSX.',
    retryable: false,
  },
  DUPLICATE_FILE: {
    code: 'DUPLICATE_FILE',
    message: 'Ce fichier a déjà été ajouté.',
    userMessage: 'Ce fichier a déjà été ajouté.',
    retryable: false,
  },
} as const;

// Server errors
export const SERVER_ERRORS = {
  INTERNAL_ERROR: {
    code: 'INTERNAL_ERROR',
    message: 'Une erreur est survenue sur le serveur. Notre équipe technique a été notifiée.',
    userMessage:
      'Une erreur est survenue sur le serveur. Notre équipe technique a été notifiée. Veuillez réessayer dans quelques instants.',
    retryable: true,
  },
  SERVICE_UNAVAILABLE: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'Le service est temporairement indisponible.',
    userMessage: 'Le service est temporairement indisponible. Veuillez réessayer dans quelques minutes.',
    retryable: true,
  },
} as const;

// Document errors
export const DOCUMENT_ERRORS = {
  DOCUMENT_NOT_FOUND: {
    code: 'DOCUMENT_NOT_FOUND',
    message: 'Le document est introuvable.',
    userMessage: 'Le document est introuvable. Il a peut-être été supprimé.',
    retryable: false,
  },
  DOCUMENT_IN_USE: {
    code: 'DOCUMENT_IN_USE',
    message: 'Ce document est actuellement utilisé.',
    userMessage: 'Ce document est actuellement utilisé et ne peut pas être supprimé. Veuillez réessayer plus tard.',
    retryable: false,
  },
} as const;

// Generic fallback error
export const GENERIC_ERROR = {
  code: 'UNKNOWN_ERROR',
  message: 'Une erreur inattendue est survenue.',
  userMessage: 'Une erreur inattendue est survenue. Veuillez réessayer.',
  retryable: false,
} as const;

// Export all errors in a single object for easy access
export const ERROR_DICTIONARY = {
  NETWORK: NETWORK_ERRORS,
  AUTH: AUTH_ERRORS,
  PERMISSION: PERMISSION_ERRORS,
  VALIDATION: VALIDATION_ERRORS,
  FILE: FILE_ERRORS,
  SERVER: SERVER_ERRORS,
  DOCUMENT: DOCUMENT_ERRORS,
  GENERIC: GENERIC_ERROR,
} as const;

// Type definitions
export type ErrorType = keyof typeof ERROR_DICTIONARY;
export type NetworkErrorKey = keyof typeof NETWORK_ERRORS;
export type AuthErrorKey = keyof typeof AUTH_ERRORS;
export type PermissionErrorKey = keyof typeof PERMISSION_ERRORS;
export type ValidationErrorKey = keyof typeof VALIDATION_ERRORS;
export type FileErrorKey = keyof typeof FILE_ERRORS;
export type ServerErrorKey = keyof typeof SERVER_ERRORS;
export type DocumentErrorKey = keyof typeof DOCUMENT_ERRORS;

export interface DictionaryError {
  code: string;
  message: string;
  userMessage: string;
  retryable: boolean;
}
