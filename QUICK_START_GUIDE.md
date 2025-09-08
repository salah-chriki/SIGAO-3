# Quick Start Guide: Backend Document Upload Integration

## Overview

This guide shows you how to quickly integrate document uploads to existing DAOs using the new C# backend integration.

## 1. Basic Setup

### Import the Component

```tsx
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
```

### Use in Your Component

```tsx
function MyDaoPage({ daoId }: { daoId: string }) {
  const handleDocumentAdded = (document: Document) => {
    console.log('Document uploaded:', document);
    // Handle the new document (update state, show notification, etc.)
  };

  const handleError = (error: string) => {
    console.error('Upload failed:', error);
    // Show error to user
  };

  return (
    <StandaloneDocumentUploader
      daoId={daoId}
      onDocumentAdded={handleDocumentAdded}
      onError={handleError}
    />
  );
}
```

## 2. Backend API Contract

Your C# backend endpoint should accept this structure:

### Request (multipart/form-data)
- `File`: The file being uploaded
- `Name`: Document name (required, max 255 chars)
- `Category`: Document category (required)
- `DaoId`: Target DAO ID (required)
- `Description`: Optional description (max 500 chars)

### Success Response (JSON)
```json
{
  "success": true,
  "document": {
    "id": "generated-id",
    "name": "document-name.pdf",
    "url": "download-url",
    "size": 1024,
    "category": "Contrat",
    "description": "Optional description"
  },
  "message": "Document uploaded successfully"
}
```

### Error Response (JSON)
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Descriptive error message"
  }
}
```

## 3. Example Usage Scenarios

### Simple Upload Interface

```tsx
import { useState } from 'react';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { Button } from '@/components/ui/button';

function SimpleUploadExample({ daoId }: { daoId: string }) {
  const [showUploader, setShowUploader] = useState(false);

  return (
    <div>
      <Button onClick={() => setShowUploader(!showUploader)}>
        {showUploader ? 'Hide' : 'Add Documents'}
      </Button>
      
      {showUploader && (
        <StandaloneDocumentUploader
          daoId={daoId}
          onDocumentAdded={(doc) => {
            console.log('Added:', doc.name);
            setShowUploader(false); // Hide after upload
          }}
          onError={(error) => alert(`Error: ${error}`)}
        />
      )}
    </div>
  );
}
```

### Advanced Document Management

```tsx
import { useState, useEffect } from 'react';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { fetchDocumentsForDao } from '@/lib/standalone-document-upload-api';

function AdvancedDocumentManagement({ daoId }: { daoId: string }) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);

  // Load existing documents
  useEffect(() => {
    const loadDocs = async () => {
      try {
        const docs = await fetchDocumentsForDao(daoId);
        setDocuments(docs);
      } catch (error) {
        console.error('Failed to load documents:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDocs();
  }, [daoId]);

  const handleDocumentAdded = (newDoc: Document) => {
    setDocuments(prev => [...prev, newDoc]);
  };

  if (loading) return <div>Loading documents...</div>;

  return (
    <div>
      {/* Display existing documents */}
      <h3>Current Documents ({documents.length})</h3>
      {documents.map(doc => (
        <div key={doc.id}>
          {doc.name} - {doc.category}
        </div>
      ))}

      {/* Upload new documents */}
      <h3>Add New Documents</h3>
      <StandaloneDocumentUploader
        daoId={daoId}
        onDocumentAdded={handleDocumentAdded}
        onError={console.error}
      />
    </div>
  );
}
```

## 4. Configuration

### Environment Variables

```bash
# Backend API URL (server-side)
API_URL=http://localhost:5010/api

# Optional: API host for optimization
NEXT_PUBLIC_API_HOST=localhost:5010
```

### Next.js API Proxy

The integration includes a Next.js API route at `/api/documents/upload` that:
- Forwards requests to your C# backend
- Handles authentication automatically
- Preserves file integrity
- Manages error responses

## 5. Validation Rules

The component automatically validates:

### File Requirements
- **Size**: Maximum 10MB
- **Types**: PDF, DOC, DOCX, XLS, XLSX only
- **Content**: Non-empty files only

### Metadata Requirements
- **Name**: 1-255 characters (required)
- **Category**: Valid DocumentCategory (required)
- **DaoId**: Non-empty string (required)
- **Description**: 0-500 characters (optional)

## 6. Error Handling

Common errors and solutions:

| Error | Cause | Solution |
|-------|-------|----------|
| "Authentication required" | No/invalid token | Ensure user is logged in |
| "File size exceeds limit" | File > 10MB | Use smaller file or compress |
| "File type not allowed" | Wrong file format | Use PDF, DOC, DOCX, XLS, or XLSX |
| "Network error" | Backend unreachable | Check backend is running |

## 7. Testing

### Quick Test
1. Ensure your backend is running
2. Set `API_URL` environment variable
3. Use the component in a page with a valid `daoId`
4. Try uploading a small PDF file

### Comprehensive Testing
```bash
npm test src/test/standalone-upload-backend-integration.test.ts
```

## 8. API Reference Summary

### Main Functions

```typescript
// Upload single document
import { uploadDocumentToDao } from '@/lib/standalone-document-upload-api';

// Upload multiple documents with progress
import { uploadMultipleDocumentsToDao } from '@/lib/standalone-document-upload-api';

// Fetch documents for a DAO
import { fetchDocumentsForDao } from '@/lib/standalone-document-upload-api';

// Validate upload request
import { validateUploadRequest } from '@/lib/standalone-document-upload-api';
```

### Component Props

```typescript
interface StandaloneDocumentUploaderProps {
  daoId: string;                                    // Required: Target DAO ID
  onDocumentAdded?: (document: Document) => void;   // Called when upload succeeds
  onError?: (error: string) => void;                // Called when upload fails
}
```

## 9. Next Steps

1. **Integrate into your DAO pages**: Add the uploader component where users need to add documents
2. **Customize the UI**: Modify the component styling to match your design
3. **Add notifications**: Use your notification system in the success/error callbacks
4. **Implement permissions**: Add role-based access control around the component
5. **Monitor usage**: Add analytics to track document upload patterns

---

For detailed technical documentation, see [BACKEND_UPLOAD_INTEGRATION.md](./BACKEND_UPLOAD_INTEGRATION.md).