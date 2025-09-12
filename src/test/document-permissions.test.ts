/**
 * Unit tests for document permission calculation utilities
 * 
 * Tests cover various user/document combinations including ownership detection,
 * admin role checking, and permission calculations for different scenarios.
 */

import { describe, it, expect } from 'vitest';
import {
  calculatePermissions,
  isDocumentOwner,
  isUserAdmin,
  hasDocumentOwner,
  getOwnerDisplayName,
  calculateBulkPermissions,
  filterModifiableDocuments,
  filterOwnedDocuments,
  getDocumentCounts
} from '@/lib/document-permissions';
import type { Document, DocumentPermissions } from '@/models/project';
import type { User } from '@/models/user';

// Test data fixtures
const mockUser: User = {
  id: 'user-123',
  fullName: 'John Doe',
  email: 'john.doe@example.com',
  password: 'hashed-password',
  role: 'ST',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z'
};

const mockAdmin: User = {
  id: 'admin-456',
  fullName: 'Admin User',
  email: 'admin@example.com',
  password: 'hashed-password',
  role: 'Admin',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z'
};

const mockOtherUser: User = {
  id: 'user-999',
  fullName: 'Bob Wilson',
  email: 'bob.wilson@example.com',
  password: 'hashed-password',
  role: 'CE',
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z'
};

const ownedDocument: Document = {
  id: 'doc-1',
  name: 'Owned Document.pdf',
  url: '#',
  uploadedBy: 'user-123',
  uploadedByUser: {
    id: 'user-123',
    name: 'John Doe',
    email: 'john.doe@example.com'
  }
};

const otherUserDocument: Document = {
  id: 'doc-2',
  name: 'Other User Document.pdf',
  url: '#',
  uploadedBy: 'user-789',
  uploadedByUser: {
    id: 'user-789',
    name: 'Jane Smith',
    email: 'jane.smith@example.com'
  }
};

const orphanedDocument: Document = {
  id: 'doc-3',
  name: 'Orphaned Document.pdf',
  url: '#'
  // No uploadedBy or uploadedByUser
};

const documentWithoutUserInfo: Document = {
  id: 'doc-4',
  name: 'Document Without User Info.pdf',
  url: '#',
  uploadedBy: 'unknown-user'
  // uploadedBy exists but no uploadedByUser
};

describe('Document Permission Utilities', () => {
  describe('isDocumentOwner', () => {
    it('should return true when user owns the document', () => {
      expect(isDocumentOwner(ownedDocument, mockUser)).toBe(true);
    });

    it('should return false when user does not own the document', () => {
      expect(isDocumentOwner(otherUserDocument, mockUser)).toBe(false);
    });

    it('should return false when document has no owner', () => {
      expect(isDocumentOwner(orphanedDocument, mockUser)).toBe(false);
    });

    it('should return false when user is null', () => {
      expect(isDocumentOwner(ownedDocument, null)).toBe(false);
    });

    it('should return false when document uploadedBy is undefined', () => {
      expect(isDocumentOwner(orphanedDocument, mockUser)).toBe(false);
    });
  });

  describe('isUserAdmin', () => {
    it('should return true for admin user', () => {
      expect(isUserAdmin(mockAdmin)).toBe(true);
    });

    it('should return false for non-admin user', () => {
      expect(isUserAdmin(mockUser)).toBe(false);
    });

    it('should return false when user is null', () => {
      expect(isUserAdmin(null)).toBe(false);
    });
  });

  describe('hasDocumentOwner', () => {
    it('should return true when document has an owner', () => {
      expect(hasDocumentOwner(ownedDocument)).toBe(true);
    });

    it('should return false when document has no owner', () => {
      expect(hasDocumentOwner(orphanedDocument)).toBe(false);
    });

    it('should return true when document has uploadedBy but no user info', () => {
      expect(hasDocumentOwner(documentWithoutUserInfo)).toBe(true);
    });
  });

  describe('getOwnerDisplayName', () => {
    it('should return "You" for documents owned by current user', () => {
      expect(getOwnerDisplayName(ownedDocument, mockUser)).toBe('Votre');
    });

    it('should return owner name for documents owned by other users', () => {
      expect(getOwnerDisplayName(otherUserDocument, mockUser)).toBe('Jane Smith');
    });

    it('should return "No Owner" for orphaned documents', () => {
      expect(getOwnerDisplayName(orphanedDocument, mockUser)).toBe('No Owner');
    });

    it('should return "Unknown User" when uploadedBy exists but no user info', () => {
      expect(getOwnerDisplayName(documentWithoutUserInfo, mockUser)).toBe('Unknown User');
    });

    it('should return owner name when user is null but document has owner', () => {
      expect(getOwnerDisplayName(otherUserDocument, null)).toBe('Jane Smith');
    });
  });

  describe('calculatePermissions', () => {
    it('should grant edit and delete permissions to document owner', () => {
      const permissions = calculatePermissions(ownedDocument, mockUser);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: true,
        canDelete: true,
        isOwner: true,
        isAdmin: false
      });
    });

    it('should deny edit and delete permissions to non-owners', () => {
      const permissions = calculatePermissions(otherUserDocument, mockUser);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: false,
        canDelete: false,
        isOwner: false,
        isAdmin: false
      });
    });

    it('should grant all permissions to admin users regardless of ownership', () => {
      const permissions = calculatePermissions(otherUserDocument, mockAdmin);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: true,
        canDelete: true,
        isOwner: false,
        isAdmin: true
      });
    });

    it('should deny edit and delete permissions when user is null', () => {
      const permissions = calculatePermissions(ownedDocument, null);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: false,
        canDelete: false,
        isOwner: false,
        isAdmin: false
      });
    });

    it('should handle orphaned documents correctly', () => {
      const permissions = calculatePermissions(orphanedDocument, mockUser);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: false,
        canDelete: false,
        isOwner: false,
        isAdmin: false
      });
    });

    it('should grant admin permissions for orphaned documents', () => {
      const permissions = calculatePermissions(orphanedDocument, mockAdmin);
      
      expect(permissions).toEqual({
        canView: true,
        canEdit: true,
        canDelete: true,
        isOwner: false,
        isAdmin: true
      });
    });
  });

  describe('calculateBulkPermissions', () => {
    const documents = [ownedDocument, otherUserDocument, orphanedDocument];

    it('should calculate permissions for multiple documents', () => {
      const permissionsMap = calculateBulkPermissions(documents, mockUser);
      
      expect(permissionsMap.size).toBe(3);
      expect(permissionsMap.get('doc-1')?.canEdit).toBe(true);
      expect(permissionsMap.get('doc-2')?.canEdit).toBe(false);
      expect(permissionsMap.get('doc-3')?.canEdit).toBe(false);
    });

    it('should handle admin user for bulk permissions', () => {
      const permissionsMap = calculateBulkPermissions(documents, mockAdmin);
      
      expect(permissionsMap.size).toBe(3);
      expect(permissionsMap.get('doc-1')?.canEdit).toBe(true);
      expect(permissionsMap.get('doc-2')?.canEdit).toBe(true);
      expect(permissionsMap.get('doc-3')?.canEdit).toBe(true);
    });

    it('should handle null user for bulk permissions', () => {
      const permissionsMap = calculateBulkPermissions(documents, null);
      
      expect(permissionsMap.size).toBe(3);
      expect(permissionsMap.get('doc-1')?.canEdit).toBe(false);
      expect(permissionsMap.get('doc-2')?.canEdit).toBe(false);
      expect(permissionsMap.get('doc-3')?.canEdit).toBe(false);
    });

    it('should skip documents without IDs', () => {
      const documentsWithoutId = [
        { ...ownedDocument, id: undefined },
        otherUserDocument
      ];
      
      const permissionsMap = calculateBulkPermissions(documentsWithoutId, mockUser);
      
      expect(permissionsMap.size).toBe(1);
      expect(permissionsMap.has('doc-2')).toBe(true);
    });
  });

  describe('filterModifiableDocuments', () => {
    const documents = [ownedDocument, otherUserDocument, orphanedDocument];

    it('should return only documents the user can modify', () => {
      const modifiable = filterModifiableDocuments(documents, mockUser);
      
      expect(modifiable).toHaveLength(1);
      expect(modifiable[0].id).toBe('doc-1');
    });

    it('should return all documents for admin users', () => {
      const modifiable = filterModifiableDocuments(documents, mockAdmin);
      
      expect(modifiable).toHaveLength(3);
    });

    it('should return empty array when user is null', () => {
      const modifiable = filterModifiableDocuments(documents, null);
      
      expect(modifiable).toHaveLength(0);
    });
  });

  describe('filterOwnedDocuments', () => {
    const documents = [ownedDocument, otherUserDocument, orphanedDocument];

    it('should return only documents owned by the user', () => {
      const owned = filterOwnedDocuments(documents, mockUser);
      
      expect(owned).toHaveLength(1);
      expect(owned[0].id).toBe('doc-1');
    });

    it('should return empty array when user owns no documents', () => {
      const owned = filterOwnedDocuments(documents, mockOtherUser);
      
      expect(owned).toHaveLength(0);
    });

    it('should return empty array when user is null', () => {
      const owned = filterOwnedDocuments(documents, null);
      
      expect(owned).toHaveLength(0);
    });
  });

  describe('getDocumentCounts', () => {
    const documents = [ownedDocument, otherUserDocument, orphanedDocument];

    it('should return correct total and owned counts', () => {
      const counts = getDocumentCounts(documents, mockUser);
      
      expect(counts).toEqual({
        total: 3,
        owned: 1
      });
    });

    it('should return zero owned count when user owns no documents', () => {
      const counts = getDocumentCounts(documents, mockOtherUser);
      
      expect(counts).toEqual({
        total: 3,
        owned: 0
      });
    });

    it('should return zero owned count when user is null', () => {
      const counts = getDocumentCounts(documents, null);
      
      expect(counts).toEqual({
        total: 3,
        owned: 0
      });
    });

    it('should handle empty document array', () => {
      const counts = getDocumentCounts([], mockUser);
      
      expect(counts).toEqual({
        total: 0,
        owned: 0
      });
    });
  });
}); 