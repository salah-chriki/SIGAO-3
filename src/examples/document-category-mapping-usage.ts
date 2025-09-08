import type { DocumentCategory } from '@/lib/types';
import {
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

/**
 * Example usage of document category mapping utilities
 */

// Example 1: Converting single categories
console.log('=== Single Category Conversion ===');

const frontendCategory: DocumentCategory = "Dossier d'Appel d'Offres";
const backendCategory = mapCategoryToBackend(frontendCategory);
console.log(`Frontend: "${frontendCategory}" -> Backend: "${backendCategory}"`);

const backendEnum = "CahierClausesTechniquesParticulieres";
const frontendDisplay = mapCategoryToFrontend(backendEnum);
console.log(`Backend: "${backendEnum}" -> Frontend: "${frontendDisplay}"`);

// Example 2: Converting arrays of categories
console.log('\n=== Array Category Conversion ===');

const frontendCategories: DocumentCategory[] = [
  "Dossier d'Appel d'Offres",
  "Plans Techniques",
  "Contrat",
  "Autre"
];

const backendCategories = mapCategoriesToBackend(frontendCategories);
console.log('Frontend categories:', frontendCategories);
console.log('Backend categories:', backendCategories);

// Convert back to verify
const convertedBack = mapCategoriesToFrontend(backendCategories);
console.log('Converted back:', convertedBack);

// Example 3: Validation
console.log('\n=== Category Validation ===');

const testCategories = [
  "Dossier d'Appel d'Offres", // Valid frontend
  "DossierAppelOffres",       // Valid backend
  "Invalid Category",         // Invalid
  ""                          // Empty
];

testCategories.forEach(category => {
  const isFrontendValid = isValidFrontendCategory(category);
  const isBackendValid = isValidBackendCategory(category);
  console.log(`"${category}": Frontend valid: ${isFrontendValid}, Backend valid: ${isBackendValid}`);
});

// Example 4: Getting all available categories
console.log('\n=== Available Categories ===');

const allFrontendCategories = getAllFrontendCategories();
console.log('All frontend categories:', allFrontendCategories);

const allBackendCategories = getAllBackendCategories();
console.log('All backend categories:', allBackendCategories);

// Example 5: Validation and conversion with error handling
console.log('\n=== Validation and Conversion ===');

const mixedCategories = [
  "Dossier d'Appel d'Offres", // Valid
  "Invalid Category",         // Invalid - will become "Autre"
  "Plans Techniques",         // Valid
  "",                         // Invalid - will become "Autre"
  "Contrat"                   // Valid
];

const validatedBackendCategories = validateAndMapCategoriesToBackend(mixedCategories);
console.log('Original categories:', mixedCategories);
console.log('Validated backend categories:', validatedBackendCategories);

// Example 6: Usage in FormData preparation (as per the design)
console.log('\n=== FormData Preparation Example ===');

interface DocumentWithCategory {
  name: string;
  file: File;
  category: DocumentCategory;
}

// Simulate documents with categories
const documentsWithCategories: DocumentWithCategory[] = [
  {
    name: 'dao.pdf',
    file: new File([''], 'dao.pdf', { type: 'application/pdf' }),
    category: "Dossier d'Appel d'Offres"
  },
  {
    name: 'plans.pdf',
    file: new File([''], 'plans.pdf', { type: 'application/pdf' }),
    category: "Plans Techniques"
  }
];

// Prepare FormData as it would be done in the actual implementation
const formData = new FormData();

// Add project data
const projectData = {
  name: 'Example Project',
  description: 'Example description'
};
formData.append('ProjectData', JSON.stringify(projectData));

// Add files
documentsWithCategories.forEach(({ file }) => {
  formData.append('Documents', file);
});

// Add categories (converted to backend format)
const categories = documentsWithCategories.map(({ category }) => category);
const backendCategoriesForApi = mapCategoriesToBackend(categories);
formData.append('DocumentCategories', JSON.stringify(backendCategoriesForApi));

console.log('FormData prepared with:');
console.log('- Project data as JSON string');
console.log('- Files:', documentsWithCategories.map(d => d.name));
console.log('- Frontend categories:', categories);
console.log('- Backend categories for API:', backendCategoriesForApi);

// Example 7: Error handling in real-world scenario
console.log('\n=== Error Handling Example ===');

function processDocumentCategories(userProvidedCategories: string[]): string[] {
  try {
    // Validate and convert categories
    const validatedCategories = validateAndMapCategoriesToBackend(userProvidedCategories);
    
    // Log any categories that were converted to "Autre"
    userProvidedCategories.forEach((original, index) => {
      if (!isValidFrontendCategory(original) && validatedCategories[index] === 'Autre') {
        console.warn(`Invalid category "${original}" was converted to "Autre"`);
      }
    });
    
    return validatedCategories;
  } catch (error) {
    console.error('Error processing document categories:', error);
    // Fallback: return array of "Autre" for each category
    return userProvidedCategories.map(() => 'Autre');
  }
}

const userCategories = [
  "Dossier d'Appel d'Offres",
  "Some Invalid Category",
  "Plans Techniques"
];

const processedCategories = processDocumentCategories(userCategories);
console.log('User provided:', userCategories);
console.log('Processed categories:', processedCategories);