/**
 * Bulk Selection Toolbar Component
 * 
 * A compact toolbar component that provides bulk selection controls and actions
 * for document lists with ownership validation.
 */

'use client';

import React, { useState } from 'react';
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
  CheckCircle, 
  XCircle,
  Edit
} from 'lucide-react';
import { useBulkDocumentSelection } from '@/hooks/use-bulk-document-selection';
import { useDocumentOperations } from '@/lib/api-middleware/document-operations';
import type { Document } from '@/models/project';

interface BulkSelectionToolbarProps {
  documents: Document[];
  projectId: string;
  onDocumentsUpdated?: () => void;
  className?: string;
  showEditAction?: boolean;
}

export function BulkSelectionToolbar({ 
  documents, 
  projectId, 
  onDocumentsUpdated,
  className,
  showEditAction = false
}: BulkSelectionToolbarProps) {
  const { bulkDeleteDocuments } = useDocumentOperations();
  const {
    state,
    actions,
    stats,
    getOperableDocuments,
    validateBulkOperation
  } = useBulkDocumentSelection(documents);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Handle bulk delete
  const handleBulkDelete = async () => {
    const operableDocuments = getOperableDocuments();
    if (operableDocuments.length === 0) return;

    setIsProcessing(true);
    setShowDeleteConfirm(false);

    try {
      const documentsToDelete = operableDocuments.map(doc => ({
        id: doc.id!,
        name: doc.name
      }));

      await bulkDeleteDocuments(projectId, documentsToDelete);
      actions.clearSelection();
      
      if (onDocumentsUpdated) {
        onDocumentsUpdated();
      }
    } catch (error) {
      console.error('Bulk delete failed:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle bulk edit (placeholder for future implementation)
  const handleBulkEdit = () => {
    // TODO: Implement bulk edit functionality
    console.log('Bulk edit not yet implemented');
  };

  const deleteValidation = validateBulkOperation('delete');
  const editValidation = validateBulkOperation('edit');
  const operableDocuments = getOperableDocuments();

  if (stats.selectableCount === 0) {
    return null; // Don't show toolbar if no documents can be selected
  }

  return (
    <div className={className}>
      {/* Main Toolbar */}
      <div className="flex items-center justify-between p-3 border rounded-lg bg-muted/30">
        <div className="flex items-center space-x-4">
          {/* Select All Checkbox */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="bulk-select-all"
              checked={stats.isAllSelected}
              onCheckedChange={(checked) => {
                if (checked) {
                  actions.selectAll();
                } else {
                  actions.deselectAll();
                }
              }}
              className="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground"
              {...(stats.isSomeSelected && !stats.isAllSelected ? { 'data-state': 'indeterminate' } : {})}
            />
            <label htmlFor="bulk-select-all" className="text-sm font-medium cursor-pointer">
              Tout sélectionner
            </label>
          </div>

          {/* Selection Count */}
          {stats.selectedCount > 0 && (
            <Badge variant="secondary">
              {stats.selectedCount} sélectionné(s)
            </Badge>
          )}

          {/* Selectable/Restricted Count */}
          <div className="text-xs text-muted-foreground">
            {stats.selectableCount} modifiable(s)
            {stats.restrictedCount > 0 && (
              <span>, {stats.restrictedCount} restreint(s)</span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2">
          {showEditAction && operableDocuments.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkEdit}
              disabled={isProcessing || !editValidation.canProceed}
            >
              <Edit className="h-4 w-4 mr-1" />
              Modifier ({operableDocuments.length})
            </Button>
          )}

          {operableDocuments.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={isProcessing || !deleteValidation.canProceed}
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Supprimer ({operableDocuments.length})
            </Button>
          )}
        </div>
      </div>

      {/* Warnings and Info */}
      {stats.selectedCount > 0 && (
        <div className="mt-2 space-y-2">
          {/* Admin Override Warning */}
          {stats.adminOverrideCount > 0 && (
            <Alert className="border-amber-200 bg-amber-50">
              <Shield className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800 text-sm">
                {stats.adminOverrideCount} document(s) appartiennent à d'autres utilisateurs. 
                Actions administrateur enregistrées.
              </AlertDescription>
            </Alert>
          )}

          {/* Validation Warnings */}
          {deleteValidation.warnings.map((warning, index) => (
            <Alert key={index} className="border-yellow-200 bg-yellow-50">
              <AlertTriangle className="h-4 w-4 text-yellow-600" />
              <AlertDescription className="text-yellow-800 text-sm">
                {warning}
              </AlertDescription>
            </Alert>
          ))}

          {/* Validation Errors */}
          {deleteValidation.errors.map((error, index) => (
            <Alert key={index} variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertDescription className="text-sm">
                {error}
              </AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              <span>Confirmer la suppression</span>
            </DialogTitle>
            <DialogDescription>
              Vous allez supprimer {operableDocuments.length} document(s). 
              Cette action est irréversible.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Documents List */}
            <div>
              <h4 className="font-medium mb-2">Documents à supprimer :</h4>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {operableDocuments.slice(0, 5).map(doc => (
                  <div key={doc.id} className="text-sm p-2 bg-muted rounded">
                    {doc.name}
                  </div>
                ))}
                {operableDocuments.length > 5 && (
                  <div className="text-sm text-muted-foreground p-2">
                    ... et {operableDocuments.length - 5} autre(s)
                  </div>
                )}
              </div>
            </div>

            {/* Admin Override Warning */}
            {stats.adminOverrideCount > 0 && (
              <Alert className="border-amber-200 bg-amber-50">
                <Shield className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  <strong>Action administrateur :</strong> {stats.adminOverrideCount} document(s) 
                  appartiennent à d'autres utilisateurs.
                </AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowDeleteConfirm(false)}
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

/**
 * Individual Document Selection Checkbox
 * 
 * Component for individual document selection within a document list
 */
interface DocumentSelectionCheckboxProps {
  document: Document;
  isSelected: boolean;
  onSelectionChange: (documentId: string, selected: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function DocumentSelectionCheckbox({
  document,
  isSelected,
  onSelectionChange,
  disabled = false,
  className
}: DocumentSelectionCheckboxProps) {
  if (!document.id) return null;

  return (
    <Checkbox
      checked={isSelected}
      onCheckedChange={(checked) => 
        onSelectionChange(document.id!, checked as boolean)
      }
      disabled={disabled}
      className={className}
      aria-label={`Sélectionner ${document.name}`}
    />
  );
}