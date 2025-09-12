/**
 * Example usage of the OwnershipBadge component
 * 
 * This file demonstrates how to use the OwnershipBadge component
 * in different scenarios and with different variants.
 */

import React from 'react';
import { OwnershipBadge } from './ownership-badge';
import { DocumentOwnershipProvider } from '@/lib/document-ownership-context';
import type { Document } from '@/lib/types';

// Example documents for demonstration
const exampleDocuments: Document[] = [
  {
    id: 'doc-1',
    name: 'my-document.pdf',
    url: '#',
    uploadedBy: 'current-user-id',
    uploadedByUser: {
      id: 'current-user-id',
      name: 'Current User',
      email: 'current@example.com'
    }
  },
  {
    id: 'doc-2',
    name: 'other-document.pdf',
    url: '#',
    uploadedBy: 'other-user-id',
    uploadedByUser: {
      id: 'other-user-id',
      name: 'Jane Smith',
      email: 'jane.smith@example.com'
    }
  },
  {
    id: 'doc-3',
    name: 'orphaned-document.pdf',
    url: '#',
    uploadedBy: undefined,
    uploadedByUser: undefined
  },
  {
    id: 'doc-4',
    name: 'admin-document.pdf',
    url: '#',
    uploadedBy: 'admin-user-id',
    uploadedByUser: {
      id: 'admin-user-id',
      name: 'Admin User',
      email: 'admin@example.com'
    }
  }
];

/**
 * Example component showing OwnershipBadge usage in a document list
 */
export function OwnershipBadgeExample() {
  return (
    <DocumentOwnershipProvider>
      <div className="space-y-6 p-6">
        <h2 className="text-2xl font-bold">OwnershipBadge Examples</h2>
        
        {/* Compact variant examples */}
        <section>
          <h3 className="text-lg font-semibold mb-3">Compact Variant (Default)</h3>
          <div className="space-y-2">
            {exampleDocuments.map((doc) => (
              <div key={doc.id} className="flex items-center gap-3 p-2 border rounded">
                <span className="font-medium">{doc.name}</span>
                <OwnershipBadge document={doc} variant="compact" />
              </div>
            ))}
          </div>
        </section>

        {/* Detailed variant examples */}
        <section>
          <h3 className="text-lg font-semibold mb-3">Detailed Variant</h3>
          <div className="space-y-2">
            {exampleDocuments.map((doc) => (
              <div key={doc.id} className="flex items-start gap-3 p-3 border rounded">
                <div className="flex-1">
                  <div className="font-medium">{doc.name}</div>
                  <div className="text-sm text-muted-foreground">
                    Size: {doc.size ? `${(doc.size / 1024).toFixed(1)} KB` : 'Unknown'}
                  </div>
                </div>
                <OwnershipBadge document={doc} variant="detailed" />
              </div>
            ))}
          </div>
        </section>

        {/* In document cards */}
        <section>
          <h3 className="text-lg font-semibold mb-3">In Document Cards</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exampleDocuments.map((doc) => (
              <div key={doc.id} className="border rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <h4 className="font-medium truncate">{doc.name}</h4>
                  <OwnershipBadge document={doc} className="ml-2" />
                </div>
                <div className="text-sm text-muted-foreground">
                  <div>Category: {doc.category || 'Uncategorized'}</div>
                  <div>Size: {doc.size ? `${(doc.size / 1024).toFixed(1)} KB` : 'Unknown'}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Custom styling examples */}
        <section>
          <h3 className="text-lg font-semibold mb-3">Custom Styling</h3>
          <div className="space-y-2">
            <div className="flex items-center gap-3 p-2 border rounded">
              <span>Large badge:</span>
              <OwnershipBadge 
                document={exampleDocuments[0]} 
                className="text-sm px-3 py-1" 
              />
            </div>
            <div className="flex items-center gap-3 p-2 border rounded">
              <span>Small badge:</span>
              <OwnershipBadge 
                document={exampleDocuments[1]} 
                className="text-xs px-1.5 py-0.5" 
              />
            </div>
          </div>
        </section>
      </div>
    </DocumentOwnershipProvider>
  );
}

/**
 * Example of using OwnershipBadge in a table row
 */
export function DocumentTableRowExample({ document }: { document: Document }) {
  return (
    <tr className="border-b">
      <td className="p-2">{document.name}</td>
      <td className="p-2">{document.category || 'N/A'}</td>
      <td className="p-2">
        {document.size ? `${(document.size / 1024).toFixed(1)} KB` : 'Unknown'}
      </td>
      <td className="p-2">
        <OwnershipBadge document={document} />
      </td>
    </tr>
  );
}

/**
 * Example of using OwnershipBadge in a list item
 */
export function DocumentListItemExample({ document }: { document: Document }) {
  return (
    <li className="flex items-center justify-between p-3 border-b last:border-b-0">
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{document.name}</div>
        <div className="text-sm text-muted-foreground">
          {document.category} • {document.size ? `${(document.size / 1024).toFixed(1)} KB` : 'Unknown size'}
        </div>
      </div>
      <div className="ml-3 flex-shrink-0">
        <OwnershipBadge document={document} variant="detailed" />
      </div>
    </li>
  );
}