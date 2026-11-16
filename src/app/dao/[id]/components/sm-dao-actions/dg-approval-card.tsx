'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Download, FolderOpen, Loader2, RefreshCw } from 'lucide-react';
import type { Document } from '@/lib/types';
import { fileProblem } from '@/components/shared/dao-documents-v2/file-kinds';
import { downloadFailureMessage, fetchFile, saveBlob } from '@/components/shared/dao-documents-v2/preview-shared';
import { uploadDocumentToDao } from '@/lib/standalone-document-upload-api';
import { FileDropZone, FileRow, FileRowList } from '@/components/shared/file-upload';
import { DG_APPROVAL_CATEGORY, isDgApprovalDocument } from './dg-approval';
import { DossierCheck } from '../action-panel';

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

const TITLE = 'Accord du Directeur Général';

/**
 * Whether the DG agreement document is there and, when missing, its upload right here, beside the publish action it
 * unlocks. One file, sent as soon as it is picked or dropped, filed as "Accord du DG": the same drop zone and file row
 * as the dossier's slots. The Documents tab stays available for everything else.
 */
export function DgApprovalCard({ documents, onGoToDocuments, daoId, onDocumentAdded }: DgApprovalCardProps) {
  const agreement = documents.find(isDgApprovalDocument);

  if (agreement) {
    return (
      <DossierCheck title={TITLE} status="Joint" tone="success" description="La publication est possible.">
        <FileRowList aria-label="Accord du DG joint">
          <AgreementRow agreement={agreement} />
        </FileRowList>
      </DossierCheck>
    );
  }

  const canUploadHere = !!daoId && !!onDocumentAdded;
  return (
    <DossierCheck
      title={TITLE}
      status="Requis"
      tone="warning"
      attention
      description={
        canUploadHere
          ? 'Joignez le document signé par le DG : la publication en dépend.'
          : 'Joignez le document signé par le DG depuis les documents du dossier : la publication en dépend.'
      }
    >
      {canUploadHere ? (
        <DgApprovalUpload daoId={daoId} onDocumentAdded={onDocumentAdded} />
      ) : (
        <Button variant="outline" size="sm" className="bg-card" onClick={onGoToDocuments}>
          <FolderOpen aria-hidden="true" />
          Téléverser dans Documents
        </Button>
      )}
    </DossierCheck>
  );
}

/** The joined agreement, with its download: the SM checks what was signed before publishing. */
function AgreementRow({ agreement }: { agreement: Document }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <FileRow
      name={agreement.name}
      size={agreement.size}
      mime={agreement.type}
      error={error}
      className={error ? undefined : 'bg-card'}
      actions={
        agreement.id && (
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            title="Télécharger"
            aria-label={`Télécharger ${agreement.name}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                saveBlob(await fetchFile({ id: agreement.id! }), agreement.name);
              } catch (e) {
                setError(downloadFailureMessage(e, agreement.name));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Download />}
          </Button>
        )
      }
    />
  );
}

/** `retry`: the upload failed (network, server); a file refused by validation is only removed */
type Sending = { file: File; progress: number; error?: string; retry?: boolean };

function DgApprovalUpload({ daoId, onDocumentAdded }: { daoId: string; onDocumentAdded: (document: Document) => void }) {
  const [sending, setSending] = useState<Sending | null>(null);

  async function send(file: File) {
    // same checks as the dossier's slots (extension, empty, 10 Mo): a dropped file skips the picker's filter
    const invalid = fileProblem(file);
    if (invalid) {
      setSending({ file, progress: 0, error: invalid });
      return;
    }
    setSending({ file, progress: 0 });
    try {
      const { document } = await uploadDocumentToDao(
        { file, name: file.name, category: DG_APPROVAL_CATEGORY, daoId },
        (loaded, total) => setSending(s => s && { ...s, progress: Math.round((loaded / total) * 100) })
      );
      // Filed under the frontend category, so the card flips to "Joint" before the list is re-fetched
      onDocumentAdded({ ...document, category: DG_APPROVAL_CATEGORY });
      setSending(null);
    } catch (error) {
      setSending({
        file,
        progress: 0,
        error: error instanceof Error && error.message ? error.message : 'la connexion a été interrompue',
        retry: true,
      });
    }
  }

  if (!sending) {
    return (
      <FileDropZone
        className="bg-card"
        multiple={false}
        label="Joindre l’accord du DG"
        onFiles={files => void send(files[0])}
      />
    );
  }

  return (
    <FileRowList aria-label="Accord du DG en cours d’envoi" aria-live="polite">
      <FileRow
        className={sending.error ? undefined : 'bg-card'}
        name={sending.file.name}
        size={sending.file.size}
        mime={sending.file.type}
        progress={sending.error ? undefined : sending.progress}
        error={sending.error && `Échec : ${sending.error}`}
        actions={
          sending.error && (
            <>
              {sending.retry && (
                <Button size="sm" variant="outline" className="h-8 px-3" onClick={() => void send(sending.file)}>
                  <RefreshCw /> Réessayer
                </Button>
              )}
              <Button size="sm" variant="ghost" className="h-8 px-3" onClick={() => setSending(null)}>
                {sending.retry ? 'Retirer' : 'Choisir un autre fichier'}
              </Button>
            </>
          )
        }
      />
    </FileRowList>
  );
}
