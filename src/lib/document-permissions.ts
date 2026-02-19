/**
 * Document ownership and permission calculation utilities
 * 
 * This module provides functions to calculate user permissions for documents
 * based on ownership and user roles, supporting the document ownership access control system.
 */

import type { Document, DocumentPermissions } from '@/models/project';
import type { User } from '@/models/user';

/**
 * Calculates permissions for a document based on user ownership and role
 * 
 * @param document - The document to check permissions for
 * @param currentUser - The current user (null if not authenticated)
 * @returns DocumentPermissions object with calculated permissions
 */
export function calculatePermissions(
  document: Document,
  currentUser: User | null
): DocumentPermissions {
  const isOwner = isDocumentOwner(document, currentUser);
  const isAdmin = isUserAdmin(currentUser);
  const isAuditor = currentUser?.role === 'Consultant';

  return {
    canView: true, // Project-based read access is handled by API
    canEdit: (isOwner || isAdmin) && !isAuditor,
    canDelete: (isOwner || isAdmin) && !isAuditor,
    isOwner,
    isAdmin,
    isAuditor: isAuditor ?? false
  };
}

/**
 * Checks if the current user is the owner of the document
 * 
 * @param document - The document to check ownership for
 * @param currentUser - The current user (null if not authenticated)
 * @returns true if the user owns the document, false otherwise
 */
export function isDocumentOwner(
  document: Document,
  currentUser: User | null
): boolean {
  if (!currentUser || !document.uploadedBy) {
    return false;
  }

  return document.uploadedBy === currentUser.id;
}

/**
 * Checks if the current user has administrator privileges
 * 
 * @param currentUser - The current user (null if not authenticated)
 * @returns true if the user is an administrator, false otherwise
 */
export function isUserAdmin(currentUser: User | null): boolean {
  if (!currentUser) {
    return false;
  }

  return currentUser.role === 'Admin';
}

/**
 * Checks if a document has an owner (not orphaned)
 * 
 * @param document - The document to check
 * @returns true if the document has an owner, false if orphaned
 */
export function hasDocumentOwner(document: Document): boolean {
  return Boolean(document.uploadedBy);
}

/**
 * Gets the display name for a document owner
 * 
 * @param document - The document to get owner info for
 * @param currentUser - The current user (for "You" display)
 * @returns Display string for the owner ("You", user name, or "No Owner")
 */
export function getOwnerDisplayName(
  document: Document,
  currentUser: User | null
): string {
  if (!hasDocumentOwner(document)) {
    return 'No Owner';
  }

  if (isDocumentOwner(document, currentUser)) {
    return 'Votre';
  }

  if (document.uploadedByUser?.name) {
    return document.uploadedByUser.name;
  }

  return 'Unknown User';
}

/**
 * Calculates permissions for multiple documents
 * 
 * @param documents - Array of documents to calculate permissions for
 * @param currentUser - The current user (null if not authenticated)
 * @returns Map of document ID to DocumentPermissions
 */
export function calculateBulkPermissions(
  documents: Document[],
  currentUser: User | null
): Map<string, DocumentPermissions> {
  const permissionsMap = new Map<string, DocumentPermissions>();

  documents.forEach(document => {
    if (document.id) {
      permissionsMap.set(document.id, calculatePermissions(document, currentUser));
    }
  });

  return permissionsMap;
}

/**
 * Filters documents to only include those the user can modify
 * 
 * @param documents - Array of documents to filter
 * @param currentUser - The current user (null if not authenticated)
 * @returns Array of documents the user can modify
 */
export function filterModifiableDocuments(
  documents: Document[],
  currentUser: User | null
): Document[] {
  return documents.filter(document => {
    const permissions = calculatePermissions(document, currentUser);
    return permissions.canEdit;
  });
}

/**
 * Filters documents to only include those owned by the current user
 * 
 * @param documents - Array of documents to filter
 * @param currentUser - The current user (null if not authenticated)
 * @returns Array of documents owned by the user
 */
export function filterOwnedDocuments(
  documents: Document[],
  currentUser: User | null
): Document[] {
  return documents.filter(document => isDocumentOwner(document, currentUser));
}

/**
 * Counts documents by ownership status
 * 
 * @param documents - Array of documents to count
 * @param currentUser - The current user (null if not authenticated)
 * @returns Object with total and owned document counts
 */
export function getDocumentCounts(
  documents: Document[],
  currentUser: User | null
): { total: number; owned: number } {
  const total = documents.length;
  const owned = filterOwnedDocuments(documents, currentUser).length;

  return { total, owned };
}