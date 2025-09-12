'use client';

import React, { createContext, useContext, ReactNode } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import type { User, Document, DocumentPermissions } from '@/lib/types';

/**
 * Context type for document ownership functionality
 */
interface DocumentOwnershipContextType {
  currentUser: User | null;
  calculatePermissions: (document: Document) => DocumentPermissions;
  isAdmin: boolean;
}

/**
 * Props for the DocumentOwnershipProvider component
 */
interface DocumentOwnershipProviderProps {
  children: ReactNode;
}

/**
 * React context for document ownership and permissions
 */
const DocumentOwnershipContext = createContext<DocumentOwnershipContextType | undefined>(undefined);

/**
 * Calculate permissions for a document based on ownership and user role
 * @param document - The document to calculate permissions for
 * @param currentUser - The current authenticated user
 * @returns DocumentPermissions object with permission flags
 */
function calculatePermissions(document: Document, currentUser: User | null): DocumentPermissions {
  // If no user is authenticated, no permissions are granted
  if (!currentUser) {
    return {
      canView: true, // Project-based read access is handled by API
      canEdit: false,
      canDelete: false,
      isOwner: false,
      isAdmin: false,
    };
  }

  const isOwner = document.uploadedBy === currentUser.id;
  const isAdmin = currentUser.role === 'Admin';

  return {
    canView: true, // Project-based read access is handled by API
    canEdit: isOwner || isAdmin,
    canDelete: isOwner || isAdmin,
    isOwner,
    isAdmin,
  };
}

/**
 * Provider component for document ownership context
 * Provides current user information and permission calculation utilities
 */
export function DocumentOwnershipProvider({ children }: DocumentOwnershipProviderProps) {
  const { user: currentUser } = useAuthStore();
  
  const isAdmin = currentUser?.role === 'Admin';

  const contextValue: DocumentOwnershipContextType = {
    currentUser,
    calculatePermissions: (document: Document) => calculatePermissions(document, currentUser),
    isAdmin,
  };

  return (
    <DocumentOwnershipContext.Provider value={contextValue}>
      {children}
    </DocumentOwnershipContext.Provider>
  );
}

/**
 * Hook to consume the document ownership context
 * @returns DocumentOwnershipContextType with current user and permission utilities
 * @throws Error if used outside of DocumentOwnershipProvider
 */
export function useDocumentOwnership(): DocumentOwnershipContextType {
  const context = useContext(DocumentOwnershipContext);
  
  if (context === undefined) {
    throw new Error('useDocumentOwnership must be used within a DocumentOwnershipProvider');
  }
  
  return context;
}

/**
 * Hook to get current user from document ownership context
 * @returns Current authenticated user or null
 */
export function useCurrentUser(): User | null {
  const { currentUser } = useDocumentOwnership();
  return currentUser;
}

/**
 * Hook to check if current user is an admin
 * @returns Boolean indicating if current user has admin role
 */
export function useIsAdmin(): boolean {
  const { isAdmin } = useDocumentOwnership();
  return isAdmin;
}

/**
 * Hook to calculate permissions for a specific document
 * @param document - The document to calculate permissions for
 * @returns DocumentPermissions object with permission flags
 */
export function useDocumentPermissions(document: Document): DocumentPermissions {
  const { calculatePermissions } = useDocumentOwnership();
  return calculatePermissions(document);
}