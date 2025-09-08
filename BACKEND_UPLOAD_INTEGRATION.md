# Backend Document Upload Integration

## Overview

This document describes the integration between the SIGAO-3 frontend and the C# backend's document upload endpoint (`/documents/upload`). The integration provides a seamless way to add documents to existing DAOs using your backend API.

## Architecture

### Components

1. **Frontend Component**: `StandaloneDocumentUploader`
2. **API Client**: `standalone-document-upload-api.ts`
3. **Next.js Proxy Route**: `/api/documents/upload`
4. **C# Backend Endpoint**: `/documents/upload`

### Data Flow

```
Frontend Component → API Client → Next.js Proxy → C# Backend
                              ↓
Frontend Component ← Response Data ← Next.js Proxy ← C# Backend
```

## Usage Examples

### Basic Integration

```tsx
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';

function DaoPage({ daoId }: { daoId: string }) {
  const handleDocumentAdded = (document: Document) => {
    console.log('New document added:', document);
    // Update your local state, refresh document list, etc.
  };

  const handleUploadError = (error: string) => {
    console.error('Upload failed:', error);
    // Show error message to user
  };

  return (
    <StandaloneDocumentUploader
      daoId={daoId}
      onDocumentAdded={handleDocumentAdded}
      onError={handleUploadError}
    />
  );
}
```

### Advanced Integration with Document Management

```tsx
import { fetchDocumentsForDao } from '@/lib/standalone-document-upload-api';

function AdvancedDaoPage({ daoId }: { daoId: string }) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [showUploader, setShowUploader] = useState(false);

  // Load existing documents
  useEffect(() => {
    const loadDocuments = async () => {
      try {
        const docs = await fetchDocumentsForDao(daoId);
        setDocuments(docs);
      } catch (error) {
        console.error('Failed to load documents:', error);
      }
    };
    
    loadDocuments();
  }, [daoId]);

  const handleDocumentAdded = (newDocument: Document) => {
    setDocuments(prev => [...prev, newDocument]);
  };

  return (
    <div>
      {/* Display existing documents */}
      <div>
        {documents.map(doc => (
          <div key={doc.id}>{doc.name}</div>
        ))}
      </div>

      {/* Upload interface */}
      {showUploader && (
        <StandaloneDocumentUploader
          daoId={daoId}
          onDocumentAdded={handleDocumentAdded}
          onError={console.error}
        />
      )}
    </div>
  );
}
```

## API Reference

### Frontend API Client

#### `uploadDocumentToDao(request: StandaloneUploadRequest): Promise<UploadDocumentResponse>`

Uploads a single document to an existing DAO.

**Parameters:**
- `request.file`: File object to upload
- `request.name`: Document name (max 255 chars)
- `request.category`: Document category
- `request.daoId`: Target DAO ID
- `request.description`: Optional description (max 500 chars)

**Returns:**
```typescript
{
  success: boolean;
  document: Document;
  message: string;
}
```

#### `uploadMultipleDocumentsToDao(requests: StandaloneUploadRequest[], onProgress?: UploadProgressCallback): Promise<BatchUploadResult>`

Uploads multiple documents with progress tracking.

**Returns:**
```typescript
{
  successful: UploadDocumentResponse[];
  failed: Array<{
    request: StandaloneUploadRequest;
    error: Error;
  }>;
}
```

#### `fetchDocumentsForDao(daoId: string): Promise<Document[]>`

Fetches all documents associated with a DAO.

#### `validateUploadRequest(request: StandaloneUploadRequest): string[]`

Validates an upload request and returns array of error messages.

### Backend Contract

Your C# backend endpoint should match this structure:

#### Request Format (multipart/form-data)

```csharp
public class UploadDocumentRequest
{
    [Required]
    public IFormFile File { get; set; }

    [Required, StringLength(255, MinimumLength = 1)]
    public string Name { get; set; }

    [Required]
    public DocumentCategory Category { get; set; }

    [Required]
    public string DaoId { get; set; }

    [StringLength(500)]
    public string? Description { get; set; }
}
```

#### Success Response Format

```json
{
  "success": true,
  "document": {
    "id": "doc-123",
    "name": "document.pdf",
    "url": "http://api/documents/doc-123/download",
    "size": 1024,
    "category": "Contrat",
    "description": "Document description"
  },
  "message": "Document uploaded successfully"
}
```

#### Error Response Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "File is required and cannot be empty",
    "details": {}
  }
}
```

## Validation Rules

### File Validation
- **Size**: Maximum 10MB
- **Types**: PDF, DOC, DOCX, XLS, XLSX only
- **Content**: File cannot be empty

### Metadata Validation
- **Name**: Required, 1-255 characters
- **Category**: Required, must be valid DocumentCategory
- **DaoId**: Required, non-empty string
- **Description**: Optional, max 500 characters

## Error Handling

### Error Codes

| Code | Description | HTTP Status |
|------|-------------|-------------|
| `INVALID_USER_TOKEN` | Authentication failed | 401 |
| `VALIDATION_ERROR` | Request validation failed | 400 |
| `OPERATION_ERROR` | Business logic error | 500 |
| `SERVER_ERROR` | Internal server error | 500 |

### Frontend Error Handling

```typescript
try {
  const result = await uploadDocumentToDao(request);
  // Handle success
} catch (error) {
  if (error.message.includes('authentication')) {
    // Handle auth error - redirect to login
  } else if (error.message.includes('validation')) {
    // Handle validation error - show user-friendly message
  } else {
    // Handle general error
  }
}
```

## Security Considerations

### Authentication
- All requests include JWT token in Authorization header
- Token is automatically retrieved from localStorage/cookies
- Next.js proxy validates token before forwarding requests

### File Security
- File type validation on both frontend and backend
- File size limits enforced
- Files are stored securely by your FileStorageService

### CORS
- Next.js proxy handles CORS for direct backend calls
- Credentials are included in requests for cookie-based auth

## Testing

### Unit Tests
Run the comprehensive test suite:
```bash
npm run test src/test/standalone-upload-backend-integration.test.ts
```

### Integration Testing
1. Start your C# backend
2. Configure API_URL environment variable
3. Test document upload through the frontend component

### Manual Testing Checklist
- [ ] Upload single PDF document
- [ ] Upload multiple documents
- [ ] Test file size validation (>10MB should fail)
- [ ] Test file type validation (JPG should fail)
- [ ] Test authentication (without token should fail)
- [ ] Test network error handling
- [ ] Verify document appears in DAO
- [ ] Test document download functionality

## Configuration

### Environment Variables

```bash
# Backend API URL (server-side)
API_URL=http://localhost:5010/api

# API host for preconnect (client-side optimization)
NEXT_PUBLIC_API_HOST=localhost:5010
```

### Next.js API Proxy

The proxy route at `/api/documents/upload` automatically:
- Forwards multipart/form-data to your backend
- Handles authentication headers
- Preserves error responses
- Maintains file integrity during transfer

## Troubleshooting

### Common Issues

1. **"Network error" on upload**
   - Check backend is running and accessible
   - Verify API_URL environment variable
   - Check CORS configuration

2. **"Authentication required" error**
   - Ensure user is logged in
   - Check token is stored in localStorage/cookies
   - Verify token hasn't expired

3. **File validation errors**
   - Check file size (<10MB)
   - Verify file type (PDF, DOC, DOCX, XLS, XLSX only)
   - Ensure file is not empty

4. **Upload progress not showing**
   - Progress tracking uses XMLHttpRequest
   - Check onProgress callback is provided
   - Verify browser supports progress events

### Debug Mode

Enable detailed logging:
```typescript
// In your component
const handleUploadError = (error: string) => {
  console.error('Upload error details:', error);
  // Show user-friendly error message
};
```

## Migration Guide

If upgrading from a previous document upload implementation:

1. **Update imports**:
   ```typescript
   // Old
   import { uploadDocument } from '@/lib/document-upload';
   
   // New
   import { uploadDocumentToDao } from '@/lib/standalone-document-upload-api';
   ```

2. **Update component usage**:
   ```typescript
   // Old
   <DocumentUploader onUpload={handleUpload} />
   
   // New
   <StandaloneDocumentUploader 
     daoId={daoId}
     onDocumentAdded={handleDocumentAdded}
     onError={handleError}
   />
   ```

3. **Update error handling**:
   - Error messages are now more specific
   - Error codes follow backend error structure
   - Authentication errors are handled automatically

## Performance Considerations

- **File chunking**: Large files use XMLHttpRequest for progress tracking
- **Batch uploads**: Multiple files are uploaded sequentially to avoid overwhelming the backend
- **Network resilience**: Failed uploads can be retried individually
- **Memory management**: Files are processed one at a time to prevent memory issues

---

For additional support or questions about the backend integration, please refer to the test files or contact the development team.