/**
 * Example usage of DocumentOwnershipProvider and related hooks
 * This file demonstrates how to integrate document ownership functionality
 * into React components for access control and permission management.
 */

import React from 'react';
import { 
  DocumentOwnershipProvider, 
  useDocumentOwnership, 
  useCurrentUser, 
  useIsAdmin, 
  useDocumentPermissions 
} from '@/lib/document-ownership-context';
import type { Document } from '@/lib/types';

// Example document data
const exampleDocument: Document = {
  id: 'doc-1',
  name: 'Project Specification.pdf',
  url: 'https://example.com/docs/spec.pdf',
  size: 1024000,
  category: 'Cahier des Clauses Techniques Particulières (CCTP)',
  type: 'application/pdf',
  description: 'Technical specifications for the project',
  uploadedBy: 'user-123',
  uploadedByUser: {
    id: 'user-123',
    name: 'John Doe',
    email: 'john.doe@example.com',
  },
};

/**
 * Component that displays document information with ownership details
 */
function DocumentCard({ document }: { document: Document }) {
  const permissions = useDocumentPermissions(document);
  const currentUser = useCurrentUser();
  const isAdmin = useIsAdmin();

  return (
    <div className="border rounded-lg p-4 mb-4">
      <h3 className="font-semibold text-lg">{document.name}</h3>
      
      {/* Ownership information */}
      <div className="mt-2 text-sm text-gray-600">
        <p>
          <strong>Owner:</strong>{' '}
          {document.uploadedByUser ? (
            permissions.isOwner ? (
              <span className="text-blue-600 font-medium">You</span>
            ) : (
              `${document.uploadedByUser.name} (${document.uploadedByUser.email} - ${document.uploadedByUser.role})`
            )
          ) : (
            <span className="text-gray-500 italic">No owner (orphaned)</span>
          )}
        </p>
      </div>

      {/* Permission indicators */}
      <div className="mt-3 flex gap-2">
        {permissions.canEdit && (
          <button 
            className="px-3 py-1 bg-blue-500 text-white rounded text-sm hover:bg-blue-600"
            onClick={() => console.log('Edit document:', document.id)}
          >
            Edit
          </button>
        )}
        
        {permissions.canDelete && (
          <button 
            className="px-3 py-1 bg-red-500 text-white rounded text-sm hover:bg-red-600"
            onClick={() => console.log('Delete document:', document.id)}
          >
            Delete
          </button>
        )}
        
        {!permissions.canEdit && !permissions.canDelete && (
          <span className="px-3 py-1 bg-gray-200 text-gray-600 rounded text-sm">
            View Only
          </span>
        )}
      </div>

      {/* Admin override indicator */}
      {isAdmin && !permissions.isOwner && (permissions.canEdit || permissions.canDelete) && (
        <div className="mt-2 text-xs text-orange-600 bg-orange-50 p-2 rounded">
          ⚠️ Admin Override: You can modify this document as an administrator
        </div>
      )}

      {/* Permission details (for debugging) */}
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-gray-500">Permission Details</summary>
        <pre className="mt-1 bg-gray-100 p-2 rounded text-xs">
          {JSON.stringify(permissions, null, 2)}
        </pre>
      </details>
    </div>
  );
}

/**
 * Component that shows current user information
 */
function UserInfo() {
  const currentUser = useCurrentUser();
  const isAdmin = useIsAdmin();

  if (!currentUser) {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded p-3 mb-4">
        <p className="text-yellow-800">No user authenticated</p>
      </div>
    );
  }

  return (
    <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4">
      <h2 className="font-semibold text-blue-900">Current User</h2>
      <p className="text-blue-800">
        <strong>Name:</strong> {currentUser.fullName}
      </p>
      <p className="text-blue-800">
        <strong>Email:</strong> {currentUser.email}
      </p>
      <p className="text-blue-800">
        <strong>Role:</strong> {currentUser.role}
        {isAdmin && <span className="ml-2 px-2 py-1 bg-red-100 text-red-800 rounded text-xs">ADMIN</span>}
      </p>
    </div>
  );
}

/**
 * Component that demonstrates bulk operations with ownership validation
 */
function BulkOperationsExample({ documents }: { documents: Document[] }) {
  const { calculatePermissions } = useDocumentOwnership();
  const currentUser = useCurrentUser();

  const editableDocuments = documents.filter(doc => 
    calculatePermissions(doc).canEdit
  );

  const viewOnlyDocuments = documents.filter(doc => 
    !calculatePermissions(doc).canEdit
  );

  return (
    <div className="border rounded-lg p-4 mb-4">
      <h3 className="font-semibold text-lg mb-3">Bulk Operations</h3>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <h4 className="font-medium text-green-700 mb-2">
            Editable Documents ({editableDocuments.length})
          </h4>
          <div className="space-y-1">
            {editableDocuments.map(doc => (
              <div key={doc.id} className="text-sm bg-green-50 p-2 rounded">
                {doc.name}
              </div>
            ))}
          </div>
          {editableDocuments.length > 0 && (
            <button 
              className="mt-2 px-3 py-1 bg-green-500 text-white rounded text-sm hover:bg-green-600"
              onClick={() => console.log('Bulk edit:', editableDocuments.map(d => d.id))}
            >
              Bulk Edit ({editableDocuments.length})
            </button>
          )}
        </div>

        <div>
          <h4 className="font-medium text-gray-700 mb-2">
            View-Only Documents ({viewOnlyDocuments.length})
          </h4>
          <div className="space-y-1">
            {viewOnlyDocuments.map(doc => (
              <div key={doc.id} className="text-sm bg-gray-50 p-2 rounded">
                {doc.name}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Main example component that demonstrates the DocumentOwnershipProvider
 */
export function DocumentOwnershipExample() {
  // Example documents with different ownership scenarios
  const documents: Document[] = [
    exampleDocument,
    {
      ...exampleDocument,
      id: 'doc-2',
      name: 'Budget Analysis.xlsx',
      uploadedBy: 'user-456',
      uploadedByUser: {
        id: 'user-456',
        name: 'Jane Smith',
        email: 'jane.smith@example.com',
      },
    },
    {
      ...exampleDocument,
      id: 'doc-3',
      name: 'Legacy Document.pdf',
      uploadedBy: undefined,
      uploadedByUser: undefined,
    },
  ];

  return (
    <DocumentOwnershipProvider>
      <div className="max-w-4xl mx-auto p-6">
        <h1 className="text-2xl font-bold mb-6">Document Ownership Example</h1>
        
        <UserInfo />
        
        <BulkOperationsExample documents={documents} />
        
        <div>
          <h2 className="text-xl font-semibold mb-4">Documents</h2>
          {documents.map(document => (
            <DocumentCard key={document.id} document={document} />
          ))}
        </div>
      </div>
    </DocumentOwnershipProvider>
  );
}

/**
 * Example of using the context in a custom hook
 */
export function useDocumentActions(document: Document) {
  const permissions = useDocumentPermissions(document);
  const isAdmin = useIsAdmin();

  const handleEdit = () => {
    if (!permissions.canEdit) {
      throw new Error('You can only modify documents you uploaded');
    }
    console.log('Editing document:', document.id);
  };

  const handleDelete = () => {
    if (!permissions.canDelete) {
      throw new Error('You can only delete documents you uploaded');
    }
    
    if (isAdmin && !permissions.isOwner) {
      const confirmed = confirm(
        'You are about to delete a document you do not own. Continue as administrator?'
      );
      if (!confirmed) return;
    }
    
    console.log('Deleting document:', document.id);
  };

  return {
    canEdit: permissions.canEdit,
    canDelete: permissions.canDelete,
    isOwner: permissions.isOwner,
    isAdminOverride: isAdmin && !permissions.isOwner,
    handleEdit,
    handleDelete,
  };
}

export default DocumentOwnershipExample;