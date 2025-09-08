/**
 * TypeScript interfaces and types for document upload functionality
 * This file contains all types related to document uploads, FormData handling,
 * and the integration between frontend and backend for document processing.
 */

import type { Document, DocumentCategory } from '@/lib/types';
import type { Project } from '@/models/project';

/**
 * Interface for maintaining File objects alongside Document metadata
 * Used by DocumentUploader to track both UI display data and actual File objects
 */
export interface DocumentWithFile {
  document: Document;
  file: File;
}

/**
 * Interface for methods exposed by DocumentUploader component
 * Allows parent components to access file objects and document data
 */
export interface DocumentUploaderRef {
  getFileObjects: () => File[];
  getFileByDocumentName: (documentName: string) => File | undefined;
  getDocumentCategories: () => string[];
  getDocumentsWithFiles: () => DocumentWithFile[];
  clearErrors: () => void;
  retryFailedUploads: () => void;
  cancelUpload: () => void;
  getUploadState: () => UploadState;
}

/**
 * Props interface for DocumentUploader component
 */
export interface DocumentUploaderProps {
  documents: Document[];
  setDocuments: (documents: Document[]) => void;
  onError?: (errors: ErrorDetails[]) => void;
  preserveStateOnError?: boolean;
}

/**
 * Interface for FormData preparation when uploading projects with documents
 * Matches the backend API contract for multipart/form-data requests
 */
export interface ProjectWithDocumentsFormData {
  ProjectData: string; // JSON stringified Project object
  Documents: File[]; // Array of File objects
  DocumentCategories: string[]; // Array of backend-compatible category strings
}

/**
 * Interface for the request structure when creating projects with documents
 * Used internally by ProjectStore for type safety
 */
export interface CreateProjectWithDocumentsRequest {
  project: Project;
  files: File[];
  categories: DocumentCategory[];
}

/**
 * Interface for the response from the backend when creating projects with documents
 */
export interface CreateProjectWithDocumentsResponse {
  id: string;
  name: string;
  // Include other Project fields as needed
  [key: string]: any;
}

/**
 * Enhanced ProjectStore interface that includes the new document upload method
 * This extends the existing ProjectStore interface with document upload capabilities
 */
export interface ProjectStoreWithDocuments {
  // Existing ProjectStore methods would be here...
  addProjectWithDocuments: (
    project: Project, 
    files: File[], 
    categories: DocumentCategory[]
  ) => Promise<Project | undefined>;
}

/**
 * Type for FormData field names used in multipart requests
 * Ensures consistency between frontend and backend field naming
 */
export type FormDataFieldNames = {
  readonly PROJECT_DATA: 'ProjectData';
  readonly DOCUMENTS: 'Documents';
  readonly DOCUMENT_CATEGORIES: 'DocumentCategories';
};

/**
 * Constant object defining FormData field names
 */
export const FORM_DATA_FIELDS: FormDataFieldNames = {
  PROJECT_DATA: 'ProjectData',
  DOCUMENTS: 'Documents',
  DOCUMENT_CATEGORIES: 'DocumentCategories',
} as const;

/**
 * Utility type for FormData preparation function parameters
 */
export interface FormDataPreparationParams {
  project: Project;
  files: File[];
  categories: string[]; // Backend-compatible category strings
}

/**
 * Type for the FormData preparation function
 */
export type PrepareFormDataFunction = (params: FormDataPreparationParams) => FormData;

// ErrorDetails is imported from error-handling.ts
import type { ErrorDetails } from '@/lib/error-handling';

/**
 * Type for upload progress tracking
 */
export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
  file?: string;
}

/**
 * Interface for upload state management
 */
export interface UploadState {
  isUploading: boolean;
  progress?: UploadProgress;
  errors: ErrorDetails[];
  completedFiles: string[];
  failedFiles: string[];
}

/**
 * Type guard to check if an object is a valid DocumentWithFile
 */
export function isDocumentWithFile(obj: any): obj is DocumentWithFile {
  return (
    obj &&
    typeof obj === 'object' &&
    obj.document &&
    typeof obj.document === 'object' &&
    typeof obj.document.name === 'string' &&
    typeof obj.document.url === 'string' &&
    obj.file &&
    obj.file instanceof File
  );
}

/**
 * Type guard to check if an array contains valid DocumentWithFile objects
 */
export function isDocumentWithFileArray(obj: any): obj is DocumentWithFile[] {
  return Array.isArray(obj) && obj.every(isDocumentWithFile);
}

/**
 * Utility type for extracting File objects from DocumentWithFile array
 */
export type ExtractFiles<T extends DocumentWithFile[]> = {
  [K in keyof T]: T[K] extends DocumentWithFile ? File : never;
};

/**
 * Utility type for extracting Document objects from DocumentWithFile array
 */
export type ExtractDocuments<T extends DocumentWithFile[]> = {
  [K in keyof T]: T[K] extends DocumentWithFile ? Document : never;
};