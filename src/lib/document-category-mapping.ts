import type { DocumentCategory } from '@/lib/types';

/**
 * Mapping between frontend display names and backend enum values
 * Frontend uses French display names, backend expects PascalCase enum values
 */
export const DOCUMENT_CATEGORY_MAPPING: Record<DocumentCategory, string> = {
  "Dossier d'Appel d'Offres": "DossierAppelOffres",
  "Cahier des Clauses Techniques Particulières (CCTP)": "CahierClausesTechniquesParticulieres",
  "Règlement de Consultation (RC)": "ReglementConsultation",
  "Plans Techniques": "PlansTechniques",
  "Spécifications Fonctionnelles": "SpecificationsFonctionnelles",
  "Contrat": "Contrat",
  "Autre": "Autre"
} as const;

/**
 * Reverse mapping from backend enum values to frontend display names
 */
export const BACKEND_TO_FRONTEND_CATEGORY_MAPPING: Record<string, DocumentCategory> = {
  "DossierAppelOffres": "Dossier d'Appel d'Offres",
  "CahierClausesTechniquesParticulieres": "Cahier des Clauses Techniques Particulières (CCTP)",
  "ReglementConsultation": "Règlement de Consultation (RC)",
  "PlansTechniques": "Plans Techniques",
  "SpecificationsFonctionnelles": "Spécifications Fonctionnelles",
  "Contrat": "Contrat",
  "Autre": "Autre"
} as const;

/**
 * Convert frontend document category to backend enum value
 * @param frontendCategory - The frontend display name
 * @returns The backend enum value, or "Autre" for null/undefined
 */
export function mapCategoryToBackend(frontendCategory: DocumentCategory | null | undefined): string {
  if (!frontendCategory) return 'Autre';
  return DOCUMENT_CATEGORY_MAPPING[frontendCategory] || 'Autre';
}

/**
 * Convert backend enum value to frontend document category
 * @param backendCategory - The backend enum value
 * @returns The frontend display name, "Autre" for empty/null values
 */
export function mapCategoryToFrontend(backendCategory: string | null | undefined): DocumentCategory {
  if (!backendCategory) return 'Autre';
  return BACKEND_TO_FRONTEND_CATEGORY_MAPPING[backendCategory] || 'Autre';
}

/**
 * Convert an array of frontend categories to backend enum values
 * @param frontendCategories - Array of frontend display names
 * @returns Array of backend enum values
 */
export function mapCategoriesToBackend(frontendCategories: DocumentCategory[]): string[] {
  return frontendCategories.map(mapCategoryToBackend);
}

/**
 * Convert an array of backend enum values to frontend categories
 * @param backendCategories - Array of backend enum values
 * @returns Array of frontend display names
 */
export function mapCategoriesToFrontend(backendCategories: string[]): DocumentCategory[] {
  return backendCategories.map(mapCategoryToFrontend);
}

/**
 * Validate if a frontend category is valid
 * @param category - The category to validate
 * @returns True if the category is valid
 */
export function isValidFrontendCategory(category: string): category is DocumentCategory {
  return category in DOCUMENT_CATEGORY_MAPPING;
}

/**
 * Validate if a backend category is valid
 * @param category - The category to validate
 * @returns True if the category is valid
 */
export function isValidBackendCategory(category: string): boolean {
  return category in BACKEND_TO_FRONTEND_CATEGORY_MAPPING;
}

/**
 * Get all available frontend categories
 * @returns Array of all frontend category display names
 */
export function getAllFrontendCategories(): DocumentCategory[] {
  return Object.keys(DOCUMENT_CATEGORY_MAPPING) as DocumentCategory[];
}

/**
 * Get all available backend categories
 * @returns Array of all backend category enum values
 */
export function getAllBackendCategories(): string[] {
  return Object.values(DOCUMENT_CATEGORY_MAPPING);
}

/**
 * Validate and convert a mixed array of categories to backend format
 * Invalid categories will be converted to "Autre"
 * @param categories - Array of categories (may contain invalid ones)
 * @returns Array of valid backend enum values
 */
export function validateAndMapCategoriesToBackend(categories: string[]): string[] {
  return categories.map(category => {
    if (isValidFrontendCategory(category as DocumentCategory)) {
      return mapCategoryToBackend(category as DocumentCategory);
    }
    // Default to "Autre" for invalid categories
    return DOCUMENT_CATEGORY_MAPPING["Autre"];
  });
}