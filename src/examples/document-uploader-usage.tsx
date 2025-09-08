import React, { useRef } from 'react';
import { DocumentUploader } from '@/components/shared/document-uploader';
import type { Document, DocumentUploaderRef, DocumentWithFile } from '@/lib/types';

/**
 * Example component showing how to use the enhanced DocumentUploader
 * with file object retrieval capabilities
 */
export function DocumentUploaderExample() {
  const [documents, setDocuments] = React.useState<Document[]>([]);
  const uploaderRef = useRef<DocumentUploaderRef>(null);

  const handleSubmit = () => {
    if (!uploaderRef.current) return;

    // Get all File objects for upload
    const fileObjects = uploaderRef.current.getFileObjects();
    console.log('Files to upload:', fileObjects);

    // Get document categories in the same order as files
    const categories = uploaderRef.current.getDocumentCategories();
    console.log('Document categories:', categories);

    // Get complete DocumentWithFile objects
    const documentsWithFiles = uploaderRef.current.getDocumentsWithFiles();
    console.log('Documents with files:', documentsWithFiles);

    // Example: Create FormData for multipart upload
    const formData = new FormData();
    
    // Add project data
    const projectData = {
      name: 'Example Project',
      description: 'Example description'
    };
    formData.append('ProjectData', JSON.stringify(projectData));

    // Add files
    fileObjects.forEach((file) => {
      formData.append('Documents', file);
    });

    // Add categories
    formData.append('DocumentCategories', JSON.stringify(categories));

    console.log('FormData prepared for upload');
  };

  const handleGetSpecificFile = (documentName: string) => {
    if (!uploaderRef.current) return;

    const file = uploaderRef.current.getFileByDocumentName(documentName);
    if (file) {
      console.log(`Found file for ${documentName}:`, file);
    } else {
      console.log(`No file found for ${documentName}`);
    }
  };

  return (
    <div className="space-y-4">
      <h2>Enhanced Document Uploader Example</h2>
      
      <DocumentUploader 
        ref={uploaderRef}
        documents={documents} 
        setDocuments={setDocuments} 
      />

      <div className="flex gap-2">
        <button 
          onClick={handleSubmit}
          className="px-4 py-2 bg-blue-500 text-white rounded"
        >
          Submit with Files
        </button>
        
        <button 
          onClick={() => handleGetSpecificFile('example.pdf')}
          className="px-4 py-2 bg-green-500 text-white rounded"
        >
          Get Specific File
        </button>
      </div>

      {documents.length > 0 && (
        <div>
          <h3>Current Documents:</h3>
          <ul>
            {documents.map((doc) => (
              <li key={doc.name}>
                {doc.name} - {doc.category}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Example of how to use DocumentWithFile interface in other components
 */
export function processDocumentsWithFiles(documentsWithFiles: DocumentWithFile[]) {
  return documentsWithFiles.map(({ document, file }) => ({
    // Document metadata
    name: document.name,
    category: document.category,
    size: document.size,
    
    // File object for upload
    fileData: file,
    
    // Additional processing
    isLargeFile: file.size > 5 * 1024 * 1024, // > 5MB
    fileExtension: file.name.split('.').pop()?.toLowerCase(),
  }));
}