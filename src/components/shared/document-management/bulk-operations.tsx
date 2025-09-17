/**
 * Bulk Operations Component with Ownership Validation
 * 
 * This component provides bulk document operations with proper ownership validation,
 * UI feedback for which documents will be affected vs skipped, and admin override support.
 */

'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from '@/components/ui/dialog';
import { 
  Trash2, 
  AlertTriangle, 
  Shield, 
  CircleCheckBig as CheckCircle, 
  CircleX as XCircle,
  Users,
  User
} from 'lucide-react';
import { useDocumentOwnership } from '@/lib/document-ownership-context';
import { useDocumentOperations } from '@/lib/api-middleware/document-operations';
import type { Document } from '@/models/project';

interface BulkOperationsProps {
  documents: Document[];
  projectId: string;
  onDocumentsUpdated?: () => void;
  className?: string;
}

interface BulkOperationResult {
  successful: Document[];
  skipped: Document[];
  failed: Document[];
}

interface BulkSelectionState {
  selectedDocuments: Set<string>;
  selectableDocuments: Document[];
  restrictedDocuments: Document[];
}

export function BulkOperations({ 
  documents, 
  projectId, 
  onDocumentsUpdated,
  className 
}: BulkOperationsProps) {
  const { currentUser, calculatePermissions, isAdmin } = useDocumentOwnership();
  const { bulkDeleteDocuments } = useDocumentOperations();
  
  const [selectedDocuments, setSelectedDocuments] = useState<Set<string>>(new Set());
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastOperationResult, setLastOperationResult] = useState<BulkOperationResult | null>(null);

  // Calculate which documents can be selected based on ownership
  const bulkSelectionState = useMemo((): BulkSelectionState => {
    const selectableDocuments: Document[] = [];
    const restrictedDocuments: Document[] = [];

    documents.forEach(doc => {
      const permissions = calculatePermissions(doc);
      if (permissions.canDelete) {
        selectableDocuments.push(doc);
      } else {
        restrictedDocuments.push(doc);
      }
    });

    return {
      selectedDocuments,
      selectableDocuments,
      restrictedDocuments
    };
  }, [documents, calculatePermissions, selectedDocuments]);

  // Get selected documents that can actually be operated on
  const operableSelectedDocuments = useMemo(() => {
    return bulkSelectionState.selectableDocuments.filter(doc => 
      selectedDocuments.has(doc.id!)
    );
  }, [bulkSelectionState.selectableDocuments, selectedDocuments]);

  // Handle individual document selection
  const handleDocumentSelect = (documentId: string, checked: boolean) => {
    const newSelection = new Set(selectedDocuments);
    if (checked) {
      newSelection.add(documentId);
    } else {
      newSelection.delete(documentId);
    }
    setSelectedDocuments(newSelection);
  };

  // Handle select all for selectable documents
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      const allSelectableIds = new Set(
        bulkSelectionState.selectableDocuments
          .filter(doc => doc.id)
          .map(doc => doc.id!)
      );
      setSelectedDocuments(allSelectableIds);
    } else {
      setSelectedDocuments(new Set());
    }
  };

  // Check if all selectable documents are selected
  const isAllSelected = bulkSelectionState.selectableDocuments.length > 0 && 
    bulkSelectionState.selectableDocuments.every(doc => 
      doc.id && selectedDocuments.has(doc.id)
    );

  // Check if some selectable documents are selected
  const isSomeSelected = bulkSelectionState.selectableDocuments.some(doc => 
    doc.id && selectedDocuments.has(doc.id)
  );

  // Handle bulk delete operation
  const handleBulkDelete = async () => {
    if (operableSelectedDocuments.length === 0) return;

    setIsProcessing(true);
    setShowConfirmDialog(false);

    try {
      const documentsToDelete = operableSelectedDocuments.map(doc => ({
        id: doc.id!,
        name: doc.name
      }));

      const result = await bulkDeleteDocuments(projectId, documentsToDelete);
      
      // Transform result to our format
      const operationResult: BulkOperationResult = {
        successful: operableSelectedDocuments.filter(doc => 
          result.successful.includes(doc.id!)
        ),
        skipped: [], // No skipped documents in this case since we pre-filter
        failed: operableSelectedDocuments.filter(doc => 
          result.failed.some(f => f.documentId === doc.id)
        )
      };

      setLastOperationResult(operationResult);
      setSelectedDocuments(new Set());
      
      // Notify parent component to refresh
      if (onDocumentsUpdated) {
        onDocumentsUpdated();
      }
    } catch (error) {
      console.error('Bulk delete operation failed:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  // Get admin override documents (documents not owned by current user but selected)
  const adminOverrideDocuments = useMemo(() => {
    if (!isAdmin) return [];
    
    return operableSelectedDocuments.filter(doc => {
      const permissions = calculatePermissions(doc);
      return !permissions.isOwner && permissions.isAdmin;
    });
  }, [operableSelectedDocuments, isAdmin, calculatePermissions]);

  return (
    <div className={className}>
      {/* Bulk Selection Controls */}
      <div className="flex items-center justify-between p-4 border-b bg-muted/50">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="select-all"
              checked={isAllSelected}
              onCheckedChange={handleSelectAll}
              disabled={bulkSelectionState.selectableDocuments.length === 0}
              className="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
              {...(isSomeSelected && !isAllSelected ? { 'data-state': 'indeterminate' } : {})}
            />
            <label htmlFor="select-all" className="text-sm font-medium">
              Sélectionner tout
            </label>
          </div>
          
          {selectedDocuments.size > 0 && (
            <Badge variant="secondary">
              {selectedDocuments.size} sélectionné(s)
            </Badge>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {operableSelectedDocuments.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowConfirmDialog(true)}
              disabled={isProcessing}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Supprimer ({operableSelectedDocuments.length})
            </Button>
          )}
        </div>
      </div>

      {/* Selection Summary */}
      {(bulkSelectionState.restrictedDocuments.length > 0 || selectedDocuments.size > 0) && (
        <div className="p-4 space-y-3">
          {/* Ownership Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="flex items-center space-x-2">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <span>
                <strong>{bulkSelectionState.selectableDocuments.length}</strong> document(s) modifiable(s)
              </span>
            </div>
            
            {bulkSelectionState.restrictedDocuments.length > 0 && (
              <div className="flex items-center space-x-2">
                <XCircle className="h-4 w-4 text-red-600" />
                <span>
                  <strong>{bulkSelectionState.restrictedDocuments.length}</strong> document(s) restreint(s)
                </span>
              </div>
            )}
            
            {adminOverrideDocuments.length > 0 && (
              <div className="flex items-center space-x-2">
                <Shield className="h-4 w-4 text-amber-600" />
                <span>
                  <strong>{adminOverrideDocuments.length}</strong> action(s) admin
                </span>
              </div>
            )}
          </div>

          {/* Restriction Warning */}
          {bulkSelectionState.restrictedDocuments.length > 0 && !isAdmin && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {bulkSelectionState.restrictedDocuments.length} document(s) ne peuvent pas être sélectionnés 
                car vous n'en êtes pas le propriétaire. Vous ne pouvez modifier que les documents que vous avez téléchargés.
              </AlertDescription>
            </Alert>
          )}

          {/* Admin Override Warning */}
          {adminOverrideDocuments.length > 0 && (
            <Alert className="border-amber-200 bg-amber-50">
              <Shield className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800">
                En tant qu'administrateur, vous allez modifier {adminOverrideDocuments.length} document(s) 
                appartenant à d'autres utilisateurs. Cette action sera enregistrée.
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}

      {/* Document List with Selection */}
      <div className="space-y-2">
        {documents.map((doc) => {
          const permissions = calculatePermissions(doc);
          const isSelectable = permissions.canDelete;
          const isSelected = doc.id ? selectedDocuments.has(doc.id) : false;
          
          return (
            <div 
              key={doc.id} 
              className={`flex items-center justify-between p-3 border rounded-lg ${
                isSelectable ? 'hover:bg-muted/50' : 'bg-muted/20'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={(checked) => 
                    doc.id && handleDocumentSelect(doc.id, checked as boolean)
                  }
                  disabled={!isSelectable}
                  aria-label={`Sélectionner ${doc.name}`}
                />
                
                <div className="flex-1">
                  <div className="font-medium">{doc.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {doc.uploadedByUser?.name ? (
                      <span className="flex items-center space-x-1">
                        <User className="h-3 w-3" />
                        <span>
                          {permissions.isOwner ? 'Vous' : doc.uploadedByUser.name}
                        </span>
                      </span>
                    ) : (
                      <span className="flex items-center space-x-1">
                        <Users className="h-3 w-3" />
                        <span>Propriétaire inconnu</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {permissions.isOwner && (
                  <Badge variant="default" className="text-xs">
                    Vôtre
                  </Badge>
                )}
                
                {permissions.isAdmin && !permissions.isOwner && (
                  <Badge variant="secondary" className="text-xs">
                    <Shield className="h-3 w-3 mr-1" />
                    Admin
                  </Badge>
                )}
                
                {!isSelectable && (
                  <Badge variant="outline" className="text-xs text-muted-foreground">
                    Restreint
                  </Badge>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Last Operation Result */}
      {lastOperationResult && (
        <div className="mt-4 p-4 border rounded-lg bg-muted/50">
          <h4 className="font-medium mb-2">Résultat de la dernière opération</h4>
          <div className="space-y-1 text-sm">
            {lastOperationResult.successful.length > 0 && (
              <div className="flex items-center space-x-2 text-green-700">
                <CheckCircle className="h-4 w-4" />
                <span>{lastOperationResult.successful.length} document(s) supprimé(s) avec succès</span>
              </div>
            )}
            
            {lastOperationResult.failed.length > 0 && (
              <div className="flex items-center space-x-2 text-red-700">
                <XCircle className="h-4 w-4" />
                <span>{lastOperationResult.failed.length} document(s) n'ont pas pu être supprimés</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              <span>Confirmer la suppression en lot</span>
            </DialogTitle>
            <DialogDescription>
              Vous êtes sur le point de supprimer {operableSelectedDocuments.length} document(s).
              Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Documents to be deleted */}
            <div>
              <h4 className="font-medium mb-2">Documents à supprimer :</h4>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {operableSelectedDocuments.map(doc => (
                  <div key={doc.id} className="text-sm p-2 bg-muted rounded">
                    {doc.name}
                  </div>
                ))}
              </div>
            </div>

            {/* Admin override warning */}
            {adminOverrideDocuments.length > 0 && (
              <Alert className="border-amber-200 bg-amber-50">
                <Shield className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  <strong>Action administrateur :</strong> Vous allez supprimer {adminOverrideDocuments.length} document(s) 
                  appartenant à d'autres utilisateurs. Cette action sera enregistrée dans les logs d'audit.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowConfirmDialog(false)}
              disabled={isProcessing}
            >
              Annuler
            </Button>
            <Button 
              variant="destructive" 
              onClick={handleBulkDelete}
              disabled={isProcessing}
            >
              {isProcessing ? 'Suppression...' : 'Supprimer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}