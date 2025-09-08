'use client';

import React, { useState } from 'react';
import { GlobalDocumentDisplay } from '@/components/shared/global-document-display';
import type { Document } from '@/models/project';

// Example usage of GlobalDocumentDisplay component
export function GlobalDocumentDisplayExample() {
  const [documents, setDocuments] = useState<Document[]>([
    {
      name: 'contract.pdf',
      url: 'https://example.com/contract.pdf',
      size: 2048576, // 2MB
      category: 'Contrat',
    },
    {
      name: 'technical-specs.docx',
      url: 'https://example.com/specs.docx',
      size: 1024000, // ~1MB
      category: 'Spécifications Fonctionnelles',
    },
    {
      name: 'budget.xlsx',
      url: 'https://example.com/budget.xlsx',
      size: 512000, // 512KB
      category: 'Autre',
    },
  ]);

  const handleDocumentsChange = (newDocuments: Document[]) => {
    setDocuments(newDocuments);
  };

  const handleDocumentDownload = (document: Document) => {
    console.log('Downloading document:', document.name);
    // Custom download logic can be implemented here
  };

  const handleError = (errors: any[]) => {
    console.error('Document errors:', errors);
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8">
      <h1 className="text-2xl font-bold">GlobalDocumentDisplay Examples</h1>
      
      {/* Example 1: Basic display with documents */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Basic Document Display</h2>
        <GlobalDocumentDisplay
          documents={documents}
          title="Project Documents"
          onDocumentDownload={handleDocumentDownload}
        />
      </section>

      {/* Example 2: With upload functionality */}
      <section>
        <h2 className="text-xl font-semibold mb-4">With Upload Functionality</h2>
        <GlobalDocumentDisplay
          documents={documents}
          title="Editable Documents"
          showUpload={true}
          onDocumentsChange={handleDocumentsChange}
          onDocumentDownload={handleDocumentDownload}
          onError={handleError}
        />
      </section>

      {/* Example 3: Empty state */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Empty State</h2>
        <GlobalDocumentDisplay
          documents={[]}
          title="No Documents Yet"
        />
      </section>

      {/* Example 4: Empty state with upload */}
      <section>
        <h2 className="text-xl font-semibold mb-4">Empty State with Upload</h2>
        <GlobalDocumentDisplay
          documents={[]}
          title="Upload Your Documents"
          showUpload={true}
          onDocumentsChange={handleDocumentsChange}
          onError={handleError}
        />
      </section>
    </div>
  );
}