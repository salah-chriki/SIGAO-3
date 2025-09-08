# Document Management Visibility Enhancement

## Overview
Enhanced the `editable-dao-documents.tsx` component to hide the "Gestion des documents" section by default and only show it when users interact with document management actions.

## Key Changes

### 🎯 **New State Management**
- Added `isDocumentManagementVisible` state to control section visibility
- Default state is `false` (hidden) unless there are existing documents

### 🔧 **Visibility Logic**

#### **Show Management Section When:**
1. **Existing Documents**: Automatically shown if documents exist on component load
2. **Add Documents**: Clicking "Ajouter des documents" button
3. **Edit/Replace**: Clicking edit/replace document actions
4. **Delete Documents**: Initiating document deletion
5. **View Documents**: Opening document details
6. **Manual Toggle**: Clicking "Gérer les documents" button

#### **Hide Management Section:**
- User can manually hide by clicking the X button
- Default state when no documents exist

### 🎨 **UI Enhancements**

#### **When Hidden:**
```typescript
{!isDocumentManagementVisible && (
  <div className="text-center py-8">
    <Button onClick={() => setIsDocumentManagementVisible(true)}>
      <Plus className="h-5 w-5" />
      Gérer les documents
    </Button>
  </div>
)}
```

#### **When Visible:**
- Full document management interface with upload, list, and actions
- Close button (X) to hide the section
- All document CRUD operations available

### 🔄 **Auto-Show Triggers**

1. **Document Loading**:
   ```typescript
   // Show management section if there are existing documents
   if (data.length > 0) {
     setIsDocumentManagementVisible(true);
   }
   ```

2. **Document Actions**:
   ```typescript
   const handleViewDocument = useCallback((doc: Document) => {
     setSelectedDocument(doc);
     setIsViewDialogOpen(true);
     setIsDocumentManagementVisible(true); // Auto-show
   }, []);
   ```

3. **File Operations**:
   ```typescript
   const handleDeleteDocument = useCallback(async (doc: Document) => {
     // ... deletion logic
     setIsDocumentManagementVisible(true); // Auto-show
   }, [documents, toast]);
   ```

### 💡 **User Experience Benefits**

1. **Cleaner Interface**: Hidden by default for a cleaner initial view
2. **Context-Aware**: Automatically appears when needed
3. **User Control**: Manual toggle capability
4. **Intuitive**: Shows management tools when user performs document actions
5. **Progressive Disclosure**: Reveals complexity only when required

### 🎯 **Interaction Flow**

#### **Initial State (No Documents)**:
```
┌─────────────────────────────────────┐
│          Documents du DAO           │
├─────────────────────────────────────┤
│                                     │
│         [Gérer les documents]       │
│                                     │
└─────────────────────────────────────┘
```

#### **After Clicking "Gérer les documents"**:
```
┌─────────────────────────────────────┐
│          Documents du DAO           │
├─────────────────────────────────────┤
│   Gestion des documents        [X]  │
│   ┌─────────────────────────────┐   │
│   │   Document Uploader         │   │
│   │   [Ajouter des documents]   │   │
│   └─────────────────────────────┘   │
│                                     │
│   Document List (if any)            │
└─────────────────────────────────────┘
```

#### **With Existing Documents**:
```
┌─────────────────────────────────────┐
│          Documents du DAO           │
├─────────────────────────────────────┤
│   Gestion des documents        [X]  │
│   ┌─────────────────────────────┐   │
│   │   Document Uploader         │   │
│   └─────────────────────────────┘   │
│                                     │
│   📄 document1.pdf    [👁️][⬇️][⋮]   │
│   📄 document2.docx   [👁️][⬇️][⋮]   │
│   📊 spreadsheet.xlsx [👁️][⬇️][⋮]   │
└─────────────────────────────────────┘
```

### 🔧 **Technical Implementation**

#### **State Variable**:
```typescript
const [isDocumentManagementVisible, setIsDocumentManagementVisible] = useState(false);
```

#### **Conditional Rendering**:
```typescript
{isDocumentManagementVisible && (
  <>
    {/* Document Upload Section */}
    <div className="space-y-4">
      {/* Management interface */}
    </div>
  </>
)}
```

#### **Auto-Show Integration**:
- Integrated into all document action handlers
- Automatic detection of existing documents
- Smart visibility management based on user context

### ✅ **Benefits Achieved**

1. **Reduced Cognitive Load**: Simpler initial interface
2. **Better UX Flow**: Progressive disclosure of features
3. **Contextual Relevance**: Management tools appear when needed
4. **Flexibility**: User can manually control visibility
5. **Intuitive Design**: Natural interaction patterns
6. **Accessibility**: Clear actions and state indicators

The enhancement creates a more streamlined user experience where document management capabilities are revealed contextually, reducing interface complexity while maintaining full functionality.