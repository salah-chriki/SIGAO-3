# Standalone Document Upload Implementation

## Overview

This implementation provides functionality for adding documents to existing DAOs using the C# backend's `/documents/upload` endpoint. It allows users to upload documents to DAOs that have already been created, separate from the project creation workflow.

## Key Components

### 1. Service Layer (`src/lib/standalone-document-upload.ts`)

**Main Functions:**
- `uploadDocumentToDao()` - Uploads a single document
- `uploadMultipleDocumentsToDao()` - Uploads multiple documents with progress tracking
- `shouldUseStandaloneUpload()` - Determines when to use standalone upload
- `validateFileForStandaloneUpload()` - Validates files before upload

**Features:**
- ✅ FormData preparation matching C# DTO structure
- ✅ Authentication with Bearer tokens
- ✅ Error handling for C# API error responses
- ✅ Progress tracking for batch uploads
- ✅ Category mapping between frontend (French) and backend (enum) formats

### 2. UI Component (`src/components/shared/standalone-document-uploader.tsx`)

**Features:**
- ✅ Drag-and-drop file upload interface
- ✅ File metadata editing (name, category, description)
- ✅ Batch upload with progress tracking
- ✅ Real-time status indicators (pending, uploading, success, error)
- ✅ Category selection with all supported document types
- ✅ File validation with user-friendly error messages

### 3. Usage Examples (`src/examples/standalone-document-upload-usage.tsx`)

**Includes:**
- Basic integration example
- DAO page integration pattern
- Advanced integration with statistics and enhanced features

## API Integration

### C# Endpoint: `/documents/upload`

**Request Format (FormData):**
```
File: <File object>
Name: <string>
Category: <DocumentCategory enum>
DaoId: <string>
Description: <string|optional>
```

**Response Format:**
```json
{
  "success": true,
  "document": {
    "id": "string",
    "name": "string",
    "category": "string",
    "size": number,
    "type": "string",
    "url": "string"
  },
  "message": "string"
}
```

**Error Response Format:**
```json
{
  "error": {
    "code": "string",
    "message": "string",
    "details": {}
  }
}
```

## Document Category Mapping

The system maps between French display names (frontend) and PascalCase enum values (backend):

| Frontend (French) | Backend (Enum) |
|------------------|----------------|
| "Dossier d'Appel d'Offres" | "DossierAppelOffres" |
| "Cahier des Clauses Techniques Particulières (CCTP)" | "CahierClausesTechniquesParticulieres" |
| "Règlement de Consultation (RC)" | "ReglementConsultation" |
| "Plans Techniques" | "PlansTechniques" |
| "Spécifications Fonctionnelles" | "SpecificationsFonctionnelles" |
| "Contrat" | "Contrat" |
| "Autre" | "Autre" |

## Usage Patterns

### Basic Usage

```tsx
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';

function MyDAOPage({ daoId }: { daoId: string }) {
  const handleDocumentAdded = (document: Document) => {
    // Handle successful upload
    console.log('Document uploaded:', document);
  };

  const handleUploadError = (error: string) => {
    // Handle upload error
    console.error('Upload failed:', error);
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

### Integration with Existing Components

The standalone uploader can be easily integrated into existing DAO management components:

1. **Existing DAO Detail Pages** - Add a button to show/hide the uploader
2. **Document Management Interfaces** - Include as an "Add Documents" option
3. **Dashboard Widgets** - Quick upload for frequently accessed DAOs

## File Validation

**Supported File Types:**
- PDF (application/pdf)
- Word Documents (.doc, .docx)
- Excel Spreadsheets (.xls, .xlsx)

**Constraints:**
- Maximum file size: 10MB
- Files cannot be empty
- Duplicate names within the same upload session are prevented

## Error Handling

**Client-Side Validation:**
- File type validation
- File size validation  
- Duplicate name detection
- Required field validation

**Server-Side Error Handling:**
- Authentication errors (`INVALID_USER_TOKEN`)
- Validation errors (`VALIDATION_ERROR`)
- Processing errors (`PROCESSING_ERROR`)
- Operation errors (`OPERATION_ERROR`) 
- Server errors (`SERVER_ERROR`)

## Testing

The implementation includes comprehensive test coverage:

### Component Tests (`src/test/standalone-document-upload.test.tsx`)
- ✅ File selection and upload flow
- ✅ Metadata editing
- ✅ Progress tracking
- ✅ Error handling
- ✅ Batch uploads

### Service Tests (`src/test/lib/standalone-document-upload.test.ts`)
- ✅ API integration
- ✅ FormData preparation
- ✅ Error response handling
- ✅ Authentication
- ✅ Category mapping

## Integration Checklist

When integrating the standalone document upload functionality:

1. ✅ **Import the component**: `StandaloneDocumentUploader`
2. ✅ **Provide DAO ID**: Ensure you have a valid DAO ID
3. ✅ **Handle callbacks**: Implement `onDocumentAdded` and `onError` handlers
4. ✅ **Update parent state**: Refresh document lists when new documents are added
5. ✅ **Error feedback**: Show appropriate error messages to users
6. ✅ **Loading states**: Handle upload progress and loading states

## Benefits

### For Users
- ✅ **Intuitive Interface**: Drag-and-drop with familiar UI patterns
- ✅ **Batch Operations**: Upload multiple documents at once
- ✅ **Real-time Feedback**: Progress tracking and status updates
- ✅ **Error Recovery**: Clear error messages and retry options

### For Developers
- ✅ **Type Safety**: Full TypeScript coverage
- ✅ **Reusable**: Drop-in component for any DAO page
- ✅ **Well Tested**: Comprehensive test coverage
- ✅ **Consistent**: Integrates with existing design system and patterns

### For System Architecture
- ✅ **Separation of Concerns**: Standalone upload separate from project creation
- ✅ **API Compliance**: Matches C# backend expectations exactly
- ✅ **Performance**: Efficient FormData handling and progress tracking
- ✅ **Maintainable**: Clear interfaces and documentation

## Compatibility

This implementation is designed to work alongside the existing project creation workflow without conflicts:

- **Project Creation**: Uses existing `addProjectWithDocuments()` method
- **Document Management**: Uses standalone upload for existing DAOs
- **Category System**: Shared category mapping system
- **Authentication**: Uses existing auth utilities
- **Error Handling**: Consistent with existing error patterns

The system automatically determines which upload method to use based on context, ensuring seamless user experience across all document upload scenarios.