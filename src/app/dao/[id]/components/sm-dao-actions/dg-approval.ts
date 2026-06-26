import type { Document } from '@/lib/types';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';

export const DG_APPROVAL_CATEGORY = 'Accord du DG' as const;

/**
 * Whether a document is the DG agreement. Tolerant of both the frontend display
 * name ("Accord du DG") and the backend enum value ("AccordDg"), since freshly
 * uploaded documents carry the raw backend category until re-fetched/mapped.
 */
export function isDgApprovalDocument(doc: Pick<Document, 'category'>): boolean {
  return mapCategoryToFrontend(doc.category) === DG_APPROVAL_CATEGORY;
}

/**
 * Whether the DAO has a DG agreement document present.
 */
export function hasDgApprovalDocument(documents?: Document[]): boolean {
  return documents?.some(isDgApprovalDocument) ?? false;
}
