'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Check, X, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Document } from '@/lib/types';
import { useDocumentValidation } from '@/hooks/useDocumentValidation';
import { useCurrentUser } from '@/lib/document-ownership-context';

interface DocumentValidationControlProps {
  document: Document;
  projectId: string;
  onStatusChange?: (status: 'validated' | 'rejected' | 'pending') => void;
  compact?: boolean;
}

/**
 * Component that provides validate/reject actions for documents
 * Shows green (validated) or red (rejected) status badges
 */
export function DocumentValidationControl({
  document,
  projectId,
  onStatusChange,
  compact = false,
}: DocumentValidationControlProps) {
  const { getStatus, validateDocument, rejectDocument, clearValidation, getValidationStatus } = useDocumentValidation(projectId);
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const documentId = document.id || document.name || '';
  const status = getStatus(documentId);
  const validation = getValidationStatus(documentId);
  const currentUser = useCurrentUser();
  
  const isOwner = document.uploadedBy === currentUser?.id;

  const handleValidate = () => {
    validateDocument(documentId);
    onStatusChange?.('validated');
  };

  const handleRejectClick = () => {
    setIsRejectDialogOpen(true);
    setRejectionReason('');
  };

  const handleConfirmReject = () => {
    rejectDocument(documentId, rejectionReason);
    setIsRejectDialogOpen(false);
    onStatusChange?.('rejected');
  };

  const handleClear = () => {
    clearValidation(documentId);
    onStatusChange?.('pending');
  };

  if (compact) {
    // Compact view: just show the status badge
    return (
      <div className="flex items-center gap-2">
        {status === 'validated' && (
          <Badge className="bg-green-600 text-white flex items-center gap-1">
            <Check className="h-3 w-3" />
            Validé
          </Badge>
        )}
        {status === 'rejected' && (
          <Badge className="bg-red-600 text-white flex items-center gap-1" title={validation?.rejectionReason}>
            <X className="h-3 w-3" />
            Rejeté
          </Badge>
        )}
        {status === 'pending' && !isOwner && (
          <Badge variant="outline" className="text-gray-600">
            <AlertCircle className="h-3 w-3 mr-1" />
            En attente
          </Badge>
        )}
      </div>
    );
  }

  // Full view with action buttons
  return (
    <div className="space-y-2">
      {/* Status display */}
      <div className="flex items-center gap-2 mb-3">
        {status === 'validated' && (
          <div className="flex items-center gap-2 p-2 bg-green-50 rounded border border-green-200 flex-1">
            <Check className="h-5 w-5 text-green-600" />
            <span className="text-sm font-medium text-green-800">Document validé</span>
          </div>
        )}
        {status === 'rejected' && (
          <div className="flex items-center gap-2 p-2 bg-red-50 rounded border border-red-200 flex-1">
            <X className="h-5 w-5 text-red-600" />
            <div>
              <span className="text-sm font-medium text-red-800 block">Document rejeté</span>
              {validation?.rejectionReason && (
                <span className="text-xs text-red-700">{validation.rejectionReason}</span>
              )}
            </div>
          </div>
        )}
        {status === 'pending' && !isOwner && (
          <div className="flex items-center gap-2 p-2 bg-gray-50 rounded border border-gray-200 flex-1">
            <AlertCircle className="h-5 w-5 text-gray-600" />
            <span className="text-sm font-medium text-gray-800">En attente de validation</span>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant={status === 'validated' ? 'default' : 'outline'}
          className={cn(
            status === 'validated' && 'bg-green-600 hover:bg-green-700'
          )}
          onClick={handleValidate}
        >
          <Check className="h-4 w-4 mr-1" />
          Valider
        </Button>

        <Button
          size="sm"
          variant={status === 'rejected' ? 'default' : 'outline'}
          className={cn(
            status === 'rejected' && 'bg-red-600 hover:bg-red-700'
          )}
          onClick={handleRejectClick}
        >
          <X className="h-4 w-4 mr-1" />
          Rejeter
        </Button>

        {status !== 'pending' && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleClear}
          >
            Effacer
          </Button>
        )}
      </div>

      {/* Rejection reason dialog */}
      <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeter le document</DialogTitle>
            <DialogDescription>
              Veuillez fournir une raison pour le rejet de {document.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <Label htmlFor="rejection-reason">Raison du rejet</Label>
              <Textarea
                id="rejection-reason"
                placeholder="Expliquez pourquoi ce document est rejeté..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={4}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsRejectDialogOpen(false)}
            >
              Annuler
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700"
              onClick={handleConfirmReject}
            >
              <X className="h-4 w-4 mr-1" />
              Confirmer le rejet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
