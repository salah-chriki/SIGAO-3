# Document File Replacement Integration

This document describes the implementation of document file replacement functionality in the SIGAO-3 project, specifically integrated into the [`EditableDaoDocuments`](../src/components/shared/editable-dao-documents.tsx) component.

## Overview

The file replacement feature allows users to replace the actual file content of existing documents while preserving all metadata (name, category, description, etc.). This is useful when:

- A document needs to be updated with a newer version
- The original file had issues and needs to be corrected
- Content changes are required but the document's identity should remain the same

## Architecture

### Backend Integration

The feature integrates with the C# backend endpoint:
```
PUT /documents/{documentId}/replace-file
```

**Request Format:**
- Content-Type: `multipart/form-data`
- Body: `ReplaceDocumentFileRequest` DTO containing the new file

**Response Format:**
```json
{
  "success": true,
  "document": {
    // Updated document object with new file information
  },
  "message": "Document file replaced successfully"
}
```

### Frontend Components

#### 1. API Service Layer
**File:** [`src/lib/document-replace-api.ts`](../src/lib/document-replace-api.ts)

Provides the core API integration:
- `replaceDocumentFile(documentId, file)` - Main replacement function
- `validateFileForReplacement(file)` - Client-side validation
- Error handling with user-friendly messages

#### 2. Next.js API Proxy
**File:** [`src/app/api/documents/[documentId]/replace-file/route.ts`](../src/app/api/documents/[documentId]/replace-file/route.ts)

Proxies requests from client to C# backend:
- Handles authentication token forwarding
- Preserves FormData for file uploads
- Returns appropriate status codes and error messages

#### 3. Component Integration
**File:** [`src/components/shared/editable-dao-documents.tsx`](../src/components/shared/editable-dao-documents.tsx)

Enhanced with file replacement UI and logic:
- File replacement dialog with validation
- Progress indicators and error handling
- State management for replacement workflow

## User Experience

### Workflow

1. **Initiate Replacement**
   - User clicks "Replace File" button for an existing document
   - Only available for documents that are already saved (have an ID)

2. **File Selection**
   - Dialog opens showing current document information
   - User selects a new file via file input
   - Real-time validation provides immediate feedback

3. **Validation**
   - File type checking (PDF, DOC, DOCX, XLS, XLSX)
   - Size validation (max 10MB)
   - Empty file detection

4. **Confirmation**
   - Warning about irreversible action
   - Clear indication of what will be preserved vs. changed
   - Preview of new file information

5. **Execution**
   - Progress indicator during upload
   - Success/error messaging
   - Automatic UI updates

### Validation Rules

**Accepted File Types:**
- PDF (.pdf)
- Microsoft Word (.doc, .docx)
- Microsoft Excel (.xls, .xlsx)

**Size Limits:**
- Maximum file size: 10MB

**Restrictions:**
- Cannot replace files for unsaved documents
- Cannot upload empty files
- Must maintain same file format restrictions as original upload

## Security Considerations

### Authentication
- All requests require valid JWT authentication
- Tokens are automatically included via the API service layer
- Session expiration is handled gracefully with user feedback

### Authorization
- Backend enforces user permissions for document access
- Only users with edit permissions can replace files
- Ownership validation is performed server-side

### File Validation
- Strict MIME type checking
- File size limitations
- Malicious file detection (handled by backend)

## Error Handling

### Client-Side Errors
- **File Validation Errors**: Immediate feedback with specific messages
- **Network Errors**: Retry suggestions and connectivity guidance
- **Authentication Errors**: Clear session expiration messaging

### Server-Side Errors
The system handles various backend error codes:

| Error Code | User Message | Action |
|------------|--------------|---------|
| `INVALID_USER_TOKEN` | Session expired, please log in | Redirect to login |
| `DOCUMENT_NOT_FOUND` | Document not found | Refresh document list |
| `VALIDATION_ERROR` | Specific validation message | Show inline error |
| `OPERATION_ERROR` | Operation failed, please retry | Allow retry |
| `SERVER_ERROR` | Server error, contact support | Escalation guidance |

## Implementation Details

### State Management

**Component State Variables:**
```typescript
const [isReplaceDialogOpen, setIsReplaceDialogOpen] = useState(false);
const [documentToReplace, setDocumentToReplace] = useState<Document | null>(null);
const [isReplacingFile, setIsReplacingFile] = useState(false);
const [replaceFile, setReplaceFile] = useState<File | null>(null);
const [replaceFileErrors, setReplaceFileErrors] = useState<string[]>([]);
```

### Key Functions

**File Replacement Handler:**
```typescript
const handleUpdateDocument = useCallback((doc: Document) => {
  if (!doc.id) {
    // Show error for unsaved documents
    return;
  }
  
  setDocumentToReplace(doc);
  setIsReplaceDialogOpen(true);
}, []);
```

**File Validation Handler:**
```typescript
const handleReplaceFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
  const file = event.target.files?.[0];
  if (!file) return;
  
  const validationErrors = validateFileForReplacement(file);
  setReplaceFileErrors(validationErrors);
  setReplaceFile(file);
}, []);
```

### API Integration

**FormData Preparation:**
```typescript
const formData = new FormData();
formData.append('File', file);
```

**Request Execution:**
```typescript
const response = await fetch(`${apiBaseUrl}/documents/${documentId}/replace-file`, {
  method: 'PUT',
  credentials: 'include',
  headers: { ...authHeaders },
  body: formData,
});
```

## Testing

### Test Coverage
**File:** [`src/test/document-file-replacement.test.tsx`](../src/test/document-file-replacement.test.tsx)

Comprehensive test suite covering:
- Dialog opening and closing
- File validation scenarios
- Successful replacement workflow
- Error handling paths
- Edge cases (unsaved documents, network failures)

### Test Scenarios

1. **Happy Path**: Valid file replacement with successful API response
2. **Validation Errors**: Various file validation failures
3. **API Errors**: Network issues, authentication failures, server errors
4. **Edge Cases**: Unsaved documents, empty files, large files

## Accessibility

### WCAG Compliance

- **Keyboard Navigation**: Full keyboard support for all interactions
- **Screen Reader Support**: Proper ARIA labels and announcements
- **Focus Management**: Logical tab order and focus restoration
- **Error Announcements**: Live regions for validation feedback

### Implementation Features

- **File Input Labels**: Clear association between labels and inputs
- **Progress Indicators**: Accessible loading states
- **Error Messages**: Proper error association with form fields
- **Dialog Management**: Focus trapping and escape key handling

## Performance Considerations

### Optimization Strategies

1. **File Validation**: Client-side validation before API calls
2. **Progress Feedback**: Real-time upload progress indication
3. **Error Recovery**: Graceful degradation for network issues
4. **State Cleanup**: Proper cleanup of file objects and state

### Resource Management

- **Memory**: File objects are properly cleaned up after use
- **Network**: Requests are cancelled if dialog is closed
- **Storage**: No unnecessary caching of file contents

## Future Enhancements

### Potential Improvements

1. **Batch Replacement**: Support for replacing multiple files
2. **Version History**: Track file replacement history
3. **Preview**: File content preview before replacement
4. **Drag & Drop**: Enhanced file selection UX
5. **Resume Upload**: Support for interrupted uploads

### Integration Opportunities

1. **Notification System**: Email notifications for file replacements
2. **Audit Logging**: Detailed logging of replacement activities
3. **Approval Workflow**: Multi-step approval for sensitive documents
4. **Backup System**: Automatic backup of replaced files

## Troubleshooting

### Common Issues

**"Document not found" Error:**
- Document may have been deleted by another user
- Refresh the document list and try again

**"Session expired" Error:**
- User needs to log in again
- Authentication token has expired

**File Upload Fails:**
- Check file size (must be under 10MB)
- Verify file type is supported
- Check network connection

**Replacement Button Disabled:**
- Document must be saved first
- Only works for documents with valid IDs
- Check user permissions

### Debugging

**Browser Console Logs:**
```javascript
// Enable detailed logging
localStorage.setItem('debug', 'document-replacement');
```

**Network Tab Inspection:**
- Check FormData payload
- Verify authentication headers
- Review response status codes

**Component State Debugging:**
- Use React Developer Tools
- Inspect state variables related to replacement
- Check error state and validation results