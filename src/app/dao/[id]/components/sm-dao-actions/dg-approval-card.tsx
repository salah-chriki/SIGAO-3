'use client';

import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ShieldCheck, CheckCircle2, Upload } from 'lucide-react';
import type { Document } from '@/lib/types';
import { hasDgApprovalDocument } from './dg-approval';

interface DgApprovalCardProps {
  /** The DAO documents (document-store-aware list from the parent view). */
  documents: Document[];
  /** Switches to the Documents tab where the file can be uploaded. */
  onGoToDocuments: () => void;
}

/**
 * Shows whether the DG agreement document is present and, when missing, points
 * the user to the Documents tab to upload it. The upload itself is handled by
 * the dedicated documents uploader (EditableDaoDocuments) — this is status only.
 */
export function DgApprovalCard({ documents, onGoToDocuments }: DgApprovalCardProps) {
  const isPresent = hasDgApprovalDocument(documents);

  if (isPresent) {
    return (
      <Alert className="border-l-4 border-l-green-500">
        <CheckCircle2 className="h-4 w-4 text-green-600" />
        <AlertTitle>Accord du Directeur Général présent</AlertTitle>
        <AlertDescription>
          Le document d'accord du Directeur Général est présent. La publication de l'appel d'offres est autorisée.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive" className="border-l-4 border-l-amber-500">
      <ShieldCheck className="h-4 w-4" />
      <AlertTitle>Accord du Directeur Général requis</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Le document d'accord du Directeur Général doit être téléversé avant la publication de l'appel d'offres. Il
          peut être ajouté à n'importe quelle étape via l'onglet des documents.
        </p>
        <Button variant="outline" size="sm" onClick={onGoToDocuments}>
          <Upload className="mr-2 h-4 w-4" />
          Téléverser dans Documents
        </Button>
      </AlertDescription>
    </Alert>
  );
}
