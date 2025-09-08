# Document Category Selection Guide

## Overview

This guide explains how document category selection works in SIGAO-3, specifically addressing the requirement that users can only choose categories for new documents being uploaded, not for documents that already exist in the DAO.

## Key Principles

### 1. **Category Selection for New Uploads Only**
- Users can select document categories only when uploading new documents
- Existing documents in a DAO have fixed categories that cannot be modified through the upload interface
- This prevents accidental modification of existing document metadata

### 2. **Clear UI Distinction**
- **Existing Documents**: Display category as read-only badges or text
- **New Uploads**: Show interactive category selection dropdown
- **Visual Separation**: Clear distinction between existing and new documents

## Implementation Details

### StandaloneDocumentUploader Component

The [StandaloneDocumentUploader](file://c:\Users\Salah\Desktop\Work\SIGAO-3\src\components\shared\standalone-document-uploader.tsx) component implements this behavior through:

#### Pending Upload State Management
```typescript
interface PendingUpload {
  file: File;
  name: string;
  category: DocumentCategory;
  description?: string;
  status: 'pending' | 'uploading' | 'success' | 'error';
  error?: string;
  document?: Document;
}
```

#### Category Selection Logic
- Category dropdown is only shown for items in `pendingUploads` array
- Each upload has its own category selector
- Category can only be modified when `upload.status === 'pending'`
- Once uploaded, the category becomes read-only

### UI Behavior

#### Before File Selection
```
┌─────────────────────────────────────┐
│  Drop Zone: "Click to upload"      │
│  No category selectors visible     │
└─────────────────────────────────────┘
```

#### After File Selection (Pending Upload)
```
┌─────────────────────────────────────────────────────────┐
│  Documents à téléverser                                 │
│  ┌─────────────────────────────────────────────────────┐ │
│  │ 📄 document.pdf                                    │ │
│  │ Name: [editable] Category: [dropdown] Desc: [edit] │ │
│  │                                                     │ │
│  └─────────────────────────────────────────────────────┘ │
│  [Téléverser tout] [Nettoyer]                           │
└─────────────────────────────────────────────────────────┘
```

#### After Upload (Success State)
```
┌─────────────────────────────────────────────────────────┐
│  Documents à téléverser                                 │
│  ┌─────────────────────────────────────────────────────┐ │
│  │ 📄 document.pdf                            ✓ Success│ │
│  │ Name: [read-only] Category: [read-only] Desc: [ro] │ │
│  │                                                     │ │
│  └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

## Integration with Existing Documents

### DaoPageWithStandaloneUploader Example

```tsx
function DaoPageWithStandaloneUploader({ daoId }: { daoId: string }) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [showAddDocuments, setShowAddDocuments] = useState(false);

  return (
    <div>
      {/* Existing Documents - No Category Editing */}
      {documents.map(doc => (
        <div key={doc.id} className="bg-muted/20">
          <span>{doc.name}</span>
          <Badge variant="secondary">{doc.category}</Badge> {/* Read-only */}
        </div>
      ))}

      {/* New Upload Interface - Category Selection Available */}
      {showAddDocuments && (
        <div>
          <Info>You can choose category only for new documents</Info>
          <StandaloneDocumentUploader
            daoId={daoId}
            onDocumentAdded={handleDocumentAdded}
            onError={handleError}
          />
        </div>
      )}
    </div>
  );
}
```

## Available Document Categories

The system supports these document categories:

```typescript
const CATEGORIES: DocumentCategory[] = [
  "Dossier d'Appel d'Offres",
  "Cahier des Clauses Techniques Particulières (CCTP)",
  "Règlement de Consultation (RC)",
  "Plans Techniques",
  "Spécifications Fonctionnelles",
  "Contrat",
  "Autre"
];
```

## User Experience Flow

### 1. **Viewing Existing Documents**
```
User sees DAO page → Existing documents listed → Categories shown as badges
                                                ↓
                                          No edit capability
```

### 2. **Adding New Documents**
```
User clicks "Add Documents" → Upload interface appears → Select files
                                        ↓
                              Category dropdown appears → User selects category
                                        ↓
                              User uploads → Category becomes fixed
```

### 3. **Multiple Document Upload**
```
User selects multiple files → Each file gets own category selector
                                        ↓
                            User can set different category per file
                                        ↓
                            Upload all with chosen categories
```

## Validation Rules

### Category Selection Validation
- **Required**: Every uploaded document must have a category
- **Default**: "Autre" is used as default if not specified
- **Immutable**: Once uploaded, category cannot be changed through this interface

### File-Category Relationship
- No automatic category suggestion based on file type
- User must explicitly choose appropriate category
- Same file type can have different categories based on content

## Error Handling

### Invalid Category Selection
```typescript
// Validation occurs before upload
const errors = validateUploadRequest(request);
if (errors.includes('Document category is required')) {
  // Show error to user
  toast({
    variant: 'destructive',
    title: 'Category Required',
    description: 'Please select a category for all documents'
  });
}
```

### Upload Failure
- If upload fails, category selection remains editable
- User can modify category and retry upload
- Original file and metadata are preserved

## Testing Verification

### Test Scenarios
1. **Category Selection Availability**
   - ✅ New uploads show category dropdown
   - ✅ Uploaded documents don't show category dropdown
   - ✅ Existing documents show category as read-only

2. **Category Modification**
   - ✅ Can change category before upload
   - ✅ Cannot change category after upload
   - ✅ Category persists through upload process

3. **Integration Testing**
   - ✅ Existing documents remain unchanged
   - ✅ New uploads get selected categories
   - ✅ Mixed state (existing + new) works correctly

### Running Tests
```bash
# Run category selection specific tests
npm test src/test/document-category-selection-behavior.test.tsx

# Run all document upload tests
npm test src/test/standalone-upload-backend-integration.test.ts
```

## Best Practices

### For Developers
1. **Always use the `StandaloneDocumentUploader` for adding documents to existing DAOs**
2. **Don't create custom category selection for existing documents**
3. **Ensure proper state management between existing and new documents**
4. **Validate categories before submission**

### For Users
1. **Choose categories carefully during upload** - they cannot be easily changed later
2. **Use "Autre" only when no specific category applies**
3. **Group uploads by category when possible** for better organization

## Related Components

- **StandaloneDocumentUploader**: Main component for new uploads
- **EditableDaoDocuments**: For managing existing documents (separate interface)
- **DocumentItem**: Individual document display component
- **DocumentUploader**: For project creation with documents

## API Integration

### Upload Request Format
```typescript
interface StandaloneUploadRequest {
  file: File;
  name: string;
  category: DocumentCategory;  // User-selected category
  daoId: string;
  description?: string;
}
```

### Backend Validation
The C# backend validates categories and ensures they match the enum values:
```csharp
[Required]
public DocumentCategory Category { get; set; }
```

---

This guide ensures consistent behavior across the application where document category selection is only available for new uploads, maintaining data integrity and preventing accidental modifications to existing documents.