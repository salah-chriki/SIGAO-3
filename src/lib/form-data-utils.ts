/**
 * Utility functions for FormData preparation and handling
 * Used for multipart/form-data requests when uploading projects with documents
 */

import type { 
  FormDataPreparationParams, 
  PrepareFormDataFunction
} from '@/lib/document-upload-types';
import { FORM_DATA_FIELDS } from '@/lib/document-upload-types';

/**
 * Prepares FormData object for multipart/form-data request
 * Used when creating projects with document attachments
 * 
 * @param params - Object containing project data, files, and categories
 * @returns FormData object ready for HTTP request
 */
export const prepareFormData: PrepareFormDataFunction = ({ project, files, categories }) => {
  // Validate input parameters
  if (!project) {
    throw new Error('Project data is required');
  }
  
  if (!Array.isArray(files)) {
    throw new Error('Files must be provided as an array');
  }
  
  if (!Array.isArray(categories)) {
    throw new Error('Categories must be provided as an array');
  }
  
  if (files.length !== categories.length) {
    throw new Error('Number of files must match number of categories');
  }
  
  // Validate each file
  for (const file of files) {
    if (!(file instanceof File)) {
      throw new Error('All file array elements must be File objects');
    }
  }
  
  // Create FormData object
  const formData = new FormData();
  
  // Add project data as JSON string
  formData.append(FORM_DATA_FIELDS.PROJECT_DATA, JSON.stringify(project));
  
  // Add each file to the FormData
  files.forEach((file) => {
    formData.append(FORM_DATA_FIELDS.DOCUMENTS, file);
  });
  
  // Add document categories as JSON string
  formData.append(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES, JSON.stringify(categories));
  
  return formData;
};

/**
 * Type guard to check if FormData contains required fields
 * 
 * @param formData - FormData object to validate
 * @returns boolean indicating if FormData has required fields
 */
export function isValidProjectFormData(formData: FormData): boolean {
  return (
    formData.has(FORM_DATA_FIELDS.PROJECT_DATA) &&
    formData.has(FORM_DATA_FIELDS.DOCUMENTS) &&
    formData.has(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES)
  );
}

/**
 * Extracts project data from FormData
 * 
 * @param formData - FormData object containing project data
 * @returns Parsed project object or null if invalid
 */
export function extractProjectFromFormData(formData: FormData): any | null {
  try {
    const projectDataString = formData.get(FORM_DATA_FIELDS.PROJECT_DATA);
    if (typeof projectDataString === 'string') {
      return JSON.parse(projectDataString);
    }
    return null;
  } catch (error) {
    console.error('Error parsing project data from FormData:', error);
    return null;
  }
}

/**
 * Extracts files from FormData
 * 
 * @param formData - FormData object containing files
 * @returns Array of File objects
 */
export function extractFilesFromFormData(formData: FormData): File[] {
  const files: File[] = [];
  const fileEntries = formData.getAll(FORM_DATA_FIELDS.DOCUMENTS);
  
  for (const entry of fileEntries) {
    if (entry instanceof File) {
      files.push(entry);
    }
  }
  
  return files;
}

/**
 * Extracts document categories from FormData
 * 
 * @param formData - FormData object containing categories
 * @returns Array of category strings or empty array if invalid
 */
export function extractCategoriesFromFormData(formData: FormData): string[] {
  try {
    const categoriesString = formData.get(FORM_DATA_FIELDS.DOCUMENT_CATEGORIES);
    if (typeof categoriesString === 'string') {
      const categories = JSON.parse(categoriesString);
      return Array.isArray(categories) ? categories : [];
    }
    return [];
  } catch (error) {
    console.error('Error parsing categories from FormData:', error);
    return [];
  }
}

/**
 * Calculates total size of files in FormData
 * 
 * @param formData - FormData object containing files
 * @returns Total size in bytes
 */
export function calculateFormDataSize(formData: FormData): number {
  const files = extractFilesFromFormData(formData);
  return files.reduce((total, file) => total + file.size, 0);
}

/**
 * Validates FormData for project with documents upload
 * 
 * @param formData - FormData object to validate
 * @returns Object with validation result and error message
 */
export function validateProjectFormData(formData: FormData): { 
  isValid: boolean; 
  error?: string; 
} {
  if (!isValidProjectFormData(formData)) {
    return {
      isValid: false,
      error: 'FormData is missing required fields'
    };
  }
  
  const project = extractProjectFromFormData(formData);
  if (!project) {
    return {
      isValid: false,
      error: 'Invalid project data in FormData'
    };
  }
  
  const files = extractFilesFromFormData(formData);
  if (files.length === 0) {
    return {
      isValid: false,
      error: 'No files found in FormData'
    };
  }
  
  const categories = extractCategoriesFromFormData(formData);
  if (categories.length !== files.length) {
    return {
      isValid: false,
      error: 'Number of categories must match number of files'
    };
  }
  
  return { isValid: true };
}