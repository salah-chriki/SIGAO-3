import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Shield, AlertTriangle } from 'lucide-react';
import type { Document } from '@/lib/types';

// Default document for fallback when no document is provided
const defaultDocument: Document = {
  id: '',
  name: '',
  category: '',
  uploadedAt: '',
  url: '',
  size: 0,
  type: ''
};

export interface AdminOverrideDialogProps {
  /** Whether the dialog is open */
  open: boolean;
  /** Callback when dialog open state changes */
  onOpenChange: (open: boolean) => void;
  /** The document being acted upon */
  document: Document;
  /** The action being performed */
  actionName: string;
  /** The action description for the user */
  actionDescription?: string;
  /** Callback when admin confirms the action */
  onConfirm: () => void;
  /** Callback when admin cancels the action */
  onCancel?: () => void;
  /** Whether the action is destructive (affects styling) */
  destructive?: boolean;
}

/**
 * Admin override confirmation dialog component
 * Shows when administrators attempt to perform actions on documents they don't own
 */
export function AdminOverrideDialog({
  open,
  onOpenChange,
  document,
  actionName,
  actionDescription,
  onConfirm,
  onCancel,
  destructive = false
}: AdminOverrideDialogProps) {
  const handleConfirm = () => {
    onConfirm();
    onOpenChange(false);
  };

  const handleCancel = () => {
    onCancel?.();
    onOpenChange(false);
  };

  const ownerInfo = document?.uploadedByUser 
    ? `${document.uploadedByUser.name} (${document.uploadedByUser.email} - ${document.uploadedByUser.role})`
    : 'Utilisateur inconnu';

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-orange-100">
              <Shield className="h-4 w-4 text-orange-600" />
            </div>
            <AlertDialogTitle className="text-left">
              Action d'Administrateur
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-left">
            Vous êtes sur le point d'effectuer une action d'administrateur sur un document que vous ne possédez pas.
          </AlertDialogDescription>
        
        <div className="space-y-4">
          <div className="flex items-start gap-2 p-3 bg-orange-50 rounded-lg border border-orange-200">
            <AlertTriangle className="h-4 w-4 text-orange-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm">
              <div className="font-medium text-orange-800 mb-1">
                Action d'administrateur requise
              </div>
              <div className="text-orange-700">
                Ce document ne vous appartient pas. Cette action nécessite des privilèges d'administrateur.
              </div>
            </div>
          </div>
          
          <div className="space-y-2 text-sm">
            <div>
              <span className="font-medium text-gray-700">Document :</span>
              <div className="text-gray-600 break-words">{document?.name}</div>
            </div>
            
            <div>
              <span className="font-medium text-gray-700">Propriétaire :</span>
              <div className="text-gray-600">{ownerInfo}</div>
            </div>
            
            <div>
              <span className="font-medium text-gray-700">Action :</span>
              <div className="text-gray-600">
                {actionDescription || actionName}
              </div>
            </div>
          </div>

          <div className="text-sm text-gray-600">
            Voulez-vous continuer avec cette action d'administrateur ?
          </div>
        </div>
        </AlertDialogHeader>
        
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleCancel}>
            Annuler
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className={destructive ? "bg-red-600 hover:bg-red-700 focus:ring-red-600" : "bg-orange-600 hover:bg-orange-700 focus:ring-orange-600"}
          >
            <Shield className="h-4 w-4 mr-2" />
            Confirmer l'Action
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Hook to manage admin override dialog state
 */
export function useAdminOverrideDialog() {
  const [dialogState, setDialogState] = React.useState<{
    open: boolean;
    document: Document | null;
    actionName: string;
    actionDescription?: string;
    onConfirm: (() => void) | null;
    destructive?: boolean;
  }>({
    open: false,
    document: null,
    actionName: '',
    onConfirm: null,
    destructive: false
  });

  const showDialog = React.useCallback((
    document: Document,
    actionName: string,
    onConfirm: () => void,
    options?: {
      actionDescription?: string;
      destructive?: boolean;
    }
  ) => {
    setDialogState({
      open: true,
      document,
      actionName,
      actionDescription: options?.actionDescription,
      onConfirm,
      destructive: options?.destructive || false
    });
  }, []);

  const hideDialog = React.useCallback(() => {
    setDialogState(prev => ({ ...prev, open: false }));
  }, []);

  const handleConfirm = React.useCallback(() => {
    if (dialogState.onConfirm) {
      dialogState.onConfirm();
    }
    hideDialog();
  }, [dialogState.onConfirm, hideDialog]);

  return {
    dialogProps: {
      open: dialogState.open,
      onOpenChange: (open: boolean) => {
        if (!open) hideDialog();
      },
      document: dialogState.document || defaultDocument, // Provide fallback for when document is null
      actionName: dialogState.actionName,
      actionDescription: dialogState.actionDescription,
      onConfirm: handleConfirm,
      onCancel: hideDialog,
      destructive: dialogState.destructive
    },
    showDialog,
    hideDialog,
    isOpen: dialogState.open
  };
}