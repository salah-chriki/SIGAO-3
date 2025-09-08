import { describe, it, expect } from 'vitest';
import {
  DOCUMENT_CATEGORY_MAPPING,
  BACKEND_TO_FRONTEND_CATEGORY_MAPPING,
  mapCategoryToBackend,
  mapCategoryToFrontend,
  mapCategoriesToBackend,
  mapCategoriesToFrontend,
  isValidFrontendCategory,
  isValidBackendCategory,
  getAllFrontendCategories,
  getAllBackendCategories,
  validateAndMapCategoriesToBackend
} from '@/lib/document-category-mapping';
import type { DocumentCategory } from '@/lib/types';

describe('Document Category Mapping', () => {
  describe('DOCUMENT_CATEGORY_MAPPING', () => {
    it('should contain all expected frontend to backend mappings', () => {
      const expectedMappings = {
        "Dossier d'Appel d'Offres": "DossierAppelOffres",
        "Cahier des Clauses Techniques Particulières (CCTP)": "CahierClausesTechniquesParticulieres",
        "Règlement de Consultation (RC)": "ReglementConsultation",
        "Plans Techniques": "PlansTechniques",
        "Spécifications Fonctionnelles": "SpecificationsFonctionnelles",
        "Contrat": "Contrat",
        "Autre": "Autre"
      };

      expect(DOCUMENT_CATEGORY_MAPPING).toEqual(expectedMappings);
    });

    it('should have 7 category mappings', () => {
      expect(Object.keys(DOCUMENT_CATEGORY_MAPPING)).toHaveLength(7);
    });
  });

  describe('BACKEND_TO_FRONTEND_CATEGORY_MAPPING', () => {
    it('should contain all expected backend to frontend mappings', () => {
      const expectedMappings = {
        "DossierAppelOffres": "Dossier d'Appel d'Offres",
        "CahierClausesTechniquesParticulieres": "Cahier des Clauses Techniques Particulières (CCTP)",
        "ReglementConsultation": "Règlement de Consultation (RC)",
        "PlansTechniques": "Plans Techniques",
        "SpecificationsFonctionnelles": "Spécifications Fonctionnelles",
        "Contrat": "Contrat",
        "Autre": "Autre"
      };

      expect(BACKEND_TO_FRONTEND_CATEGORY_MAPPING).toEqual(expectedMappings);
    });

    it('should be the reverse of DOCUMENT_CATEGORY_MAPPING', () => {
      Object.entries(DOCUMENT_CATEGORY_MAPPING).forEach(([frontend, backend]) => {
        expect(BACKEND_TO_FRONTEND_CATEGORY_MAPPING[backend]).toBe(frontend);
      });
    });
  });

  describe('mapCategoryToBackend', () => {
    it('should convert frontend categories to backend enum values', () => {
      expect(mapCategoryToBackend("Dossier d'Appel d'Offres")).toBe("DossierAppelOffres");
      expect(mapCategoryToBackend("Cahier des Clauses Techniques Particulières (CCTP)")).toBe("CahierClausesTechniquesParticulieres");
      expect(mapCategoryToBackend("Règlement de Consultation (RC)")).toBe("ReglementConsultation");
      expect(mapCategoryToBackend("Plans Techniques")).toBe("PlansTechniques");
      expect(mapCategoryToBackend("Spécifications Fonctionnelles")).toBe("SpecificationsFonctionnelles");
      expect(mapCategoryToBackend("Contrat")).toBe("Contrat");
      expect(mapCategoryToBackend("Autre")).toBe("Autre");
    });
  });

  describe('mapCategoryToFrontend', () => {
    it('should convert backend enum values to frontend categories', () => {
      expect(mapCategoryToFrontend("DossierAppelOffres")).toBe("Dossier d'Appel d'Offres");
      expect(mapCategoryToFrontend("CahierClausesTechniquesParticulieres")).toBe("Cahier des Clauses Techniques Particulières (CCTP)");
      expect(mapCategoryToFrontend("ReglementConsultation")).toBe("Règlement de Consultation (RC)");
      expect(mapCategoryToFrontend("PlansTechniques")).toBe("Plans Techniques");
      expect(mapCategoryToFrontend("SpecificationsFonctionnelles")).toBe("Spécifications Fonctionnelles");
      expect(mapCategoryToFrontend("Contrat")).toBe("Contrat");
      expect(mapCategoryToFrontend("Autre")).toBe("Autre");
    });

    it('should default to "Autre" for unknown backend categories', () => {
      expect(mapCategoryToFrontend("UnknownCategory")).toBe("Autre");
      expect(mapCategoryToFrontend("")).toBe("Autre");
      expect(mapCategoryToFrontend("InvalidEnum")).toBe("Autre");
    });
  });

  describe('mapCategoriesToBackend', () => {
    it('should convert array of frontend categories to backend enum values', () => {
      const frontendCategories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Plans Techniques",
        "Autre"
      ];
      
      const result = mapCategoriesToBackend(frontendCategories);
      
      expect(result).toEqual([
        "DossierAppelOffres",
        "PlansTechniques",
        "Autre"
      ]);
    });

    it('should handle empty array', () => {
      expect(mapCategoriesToBackend([])).toEqual([]);
    });
  });

  describe('mapCategoriesToFrontend', () => {
    it('should convert array of backend enum values to frontend categories', () => {
      const backendCategories = [
        "DossierAppelOffres",
        "PlansTechniques",
        "Autre"
      ];
      
      const result = mapCategoriesToFrontend(backendCategories);
      
      expect(result).toEqual([
        "Dossier d'Appel d'Offres",
        "Plans Techniques",
        "Autre"
      ]);
    });

    it('should handle unknown backend categories by defaulting to "Autre"', () => {
      const backendCategories = [
        "DossierAppelOffres",
        "UnknownCategory",
        "Autre"
      ];
      
      const result = mapCategoriesToFrontend(backendCategories);
      
      expect(result).toEqual([
        "Dossier d'Appel d'Offres",
        "Autre",
        "Autre"
      ]);
    });

    it('should handle empty array', () => {
      expect(mapCategoriesToFrontend([])).toEqual([]);
    });
  });

  describe('isValidFrontendCategory', () => {
    it('should return true for valid frontend categories', () => {
      expect(isValidFrontendCategory("Dossier d'Appel d'Offres")).toBe(true);
      expect(isValidFrontendCategory("Plans Techniques")).toBe(true);
      expect(isValidFrontendCategory("Autre")).toBe(true);
    });

    it('should return false for invalid frontend categories', () => {
      expect(isValidFrontendCategory("Invalid Category")).toBe(false);
      expect(isValidFrontendCategory("")).toBe(false);
      expect(isValidFrontendCategory("DossierAppelOffres")).toBe(false); // This is backend format
    });
  });

  describe('isValidBackendCategory', () => {
    it('should return true for valid backend categories', () => {
      expect(isValidBackendCategory("DossierAppelOffres")).toBe(true);
      expect(isValidBackendCategory("PlansTechniques")).toBe(true);
      expect(isValidBackendCategory("Autre")).toBe(true);
    });

    it('should return false for invalid backend categories', () => {
      expect(isValidBackendCategory("Invalid Category")).toBe(false);
      expect(isValidBackendCategory("")).toBe(false);
      expect(isValidBackendCategory("Dossier d'Appel d'Offres")).toBe(false); // This is frontend format
    });
  });

  describe('getAllFrontendCategories', () => {
    it('should return all frontend category names', () => {
      const categories = getAllFrontendCategories();
      
      expect(categories).toHaveLength(7);
      expect(categories).toContain("Dossier d'Appel d'Offres");
      expect(categories).toContain("Cahier des Clauses Techniques Particulières (CCTP)");
      expect(categories).toContain("Règlement de Consultation (RC)");
      expect(categories).toContain("Plans Techniques");
      expect(categories).toContain("Spécifications Fonctionnelles");
      expect(categories).toContain("Contrat");
      expect(categories).toContain("Autre");
    });
  });

  describe('getAllBackendCategories', () => {
    it('should return all backend category enum values', () => {
      const categories = getAllBackendCategories();
      
      expect(categories).toHaveLength(7);
      expect(categories).toContain("DossierAppelOffres");
      expect(categories).toContain("CahierClausesTechniquesParticulieres");
      expect(categories).toContain("ReglementConsultation");
      expect(categories).toContain("PlansTechniques");
      expect(categories).toContain("SpecificationsFonctionnelles");
      expect(categories).toContain("Contrat");
      expect(categories).toContain("Autre");
    });
  });

  describe('validateAndMapCategoriesToBackend', () => {
    it('should convert valid frontend categories to backend format', () => {
      const categories = [
        "Dossier d'Appel d'Offres",
        "Plans Techniques",
        "Autre"
      ];
      
      const result = validateAndMapCategoriesToBackend(categories);
      
      expect(result).toEqual([
        "DossierAppelOffres",
        "PlansTechniques",
        "Autre"
      ]);
    });

    it('should convert invalid categories to "Autre"', () => {
      const categories = [
        "Dossier d'Appel d'Offres",
        "Invalid Category",
        "Plans Techniques",
        "",
        "Another Invalid"
      ];
      
      const result = validateAndMapCategoriesToBackend(categories);
      
      expect(result).toEqual([
        "DossierAppelOffres",
        "Autre",
        "PlansTechniques",
        "Autre",
        "Autre"
      ]);
    });

    it('should handle empty array', () => {
      expect(validateAndMapCategoriesToBackend([])).toEqual([]);
    });

    it('should handle array with all invalid categories', () => {
      const categories = ["Invalid1", "Invalid2", ""];
      const result = validateAndMapCategoriesToBackend(categories);
      
      expect(result).toEqual(["Autre", "Autre", "Autre"]);
    });
  });

  describe('Integration tests', () => {
    it('should maintain consistency between frontend and backend mappings', () => {
      // Test that every frontend category can be converted to backend and back
      getAllFrontendCategories().forEach(frontendCategory => {
        const backendCategory = mapCategoryToBackend(frontendCategory);
        const convertedBack = mapCategoryToFrontend(backendCategory);
        expect(convertedBack).toBe(frontendCategory);
      });
    });

    it('should handle round-trip conversion correctly', () => {
      const originalCategories: DocumentCategory[] = [
        "Dossier d'Appel d'Offres",
        "Plans Techniques",
        "Contrat",
        "Autre"
      ];
      
      const backendCategories = mapCategoriesToBackend(originalCategories);
      const convertedBack = mapCategoriesToFrontend(backendCategories);
      
      expect(convertedBack).toEqual(originalCategories);
    });
  });
});