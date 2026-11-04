'use client';

import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldCheck, CheckCircle2, Upload } from 'lucide-react';
import type { Document } from '@/lib/types';
import { StandaloneDocumentUploader } from '@/components/shared/standalone-document-uploader';
import { DG_APPROVAL_CATEGORY, hasDgApprovalDocument } from './dg-approval';

interface DgApprovalCardProps {
  /** The DAO documents (document-store-aware list from the parent view). */
  documents: Document[];
  /** Switches to the Documents tab, where all the DAO's documents are managed. */
  onGoToDocuments: () => void;
  /** The DAO the agreement is uploaded to; with `onDocumentAdded`, the card offers the upload itself. */
  daoId?: string;
  /** Called with the uploaded agreement, so the parent's document list (and the publish button) update at once. */
  onDocumentAdded?: (document: Document) => void;
}

/**
 * Shows whether the DG agreement document is present and, when missing, lets the user upload it right here, beside
 * the publish action it unlocks (files default to the "Accord du DG" category). The Documents tab stays available
 * for everything else.
 */
export function DgApprovalCard({ documents, onGoToDocuments, daoId, onDocumentAdded }: DgApprovalCardProps) {
  const isPresent = hasDgApprovalDocument(documents);

  if (isPresent) {
    return (
      <Alert className="border-l-4 border-l-success">
        <CheckCircle2 className="h-4 w-4 text-success" />
        <AlertTitle>Accord du Directeur Général présent</AlertTitle>
        <AlertDescription>
          Le document d'accord du Directeur Général est présent. La publication de l'appel d'offres est autorisée.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive" className="border-l-4 border-l-warning">
      <ShieldCheck className="h-4 w-4" />
      <AlertTitle>Accord du Directeur Général requis</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Le document d'accord du Directeur Général doit être téléversé avant la publication de l'appel d'offres.
          {daoId && onDocumentAdded
            ? ' Déposez-le ci-dessous : il sera classé dans la catégorie « Accord du DG ».'
            : " Il peut être ajouté à n'importe quelle étape via l'onglet des documents."}
        </p>
        {daoId && onDocumentAdded ? (
          <div className="rounded-md bg-background p-3 text-foreground">
            <StandaloneDocumentUploader
              daoId={daoId}
              defaultCategory={DG_APPROVAL_CATEGORY}
              onDocumentAdded={onDocumentAdded}
            />
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={onGoToDocuments}>
            <Upload className="mr-2 h-4 w-4" />
            Téléverser dans Documents
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
