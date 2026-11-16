'use client';

/**
 * The files of a DAO being created (« Créer un DAO »): kept in the form and sent with the dossier when it is saved.
 * Same pieces, same filing from the file name and same file checks as the dossier's « Documents » section
 * (lib/document-categories.ts, dao-documents-v2/file-kinds.ts), so a file lands in the same piece before and after
 * creation. The required pieces are listed under the files with Fourni / Manquant, like the section's slots.
 */

import React, { useState } from 'react';
import { AlertCircle, CircleDashed, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import type { Document, DocumentCategory } from '@/lib/types';
import type { DocumentWithFile, DocumentUploaderRef, DocumentUploaderProps, UploadState } from '@/lib/document-upload-types';
import { DOSSIER_PIECES, guessCategory, pieceOf } from '@/lib/document-categories';
import { fileProblem } from '@/components/shared/dao-documents-v2/file-kinds';
import { useOptionalCurrentUser } from '@/lib/document-ownership-context';
import { FileDropZone, FileRow, FileRowList } from '@/components/shared/file-upload';
import { cn } from '@/lib/utils';

/** The pieces a new dossier can hold: the required ones and « Autres documents » (the others come at later stages). */
const CREATION_PIECES = DOSSIER_PIECES.filter(p => p.requiredToSubmit || p.category === 'Autre');
/** The name's piece when a new dossier can hold it, else « Autres documents » (a « marché » comes much later). */
const creationPieceOf = (fileName: string): DocumentCategory => {
  const guess = guessCategory(fileName);
  return CREATION_PIECES.some(p => p.category === guess) ? guess : 'Autre';
};

export const REQUIRED_AT_CREATION = DOSSIER_PIECES.filter(p => p.requiredToSubmit);

/** Required pieces with no file yet, in dossier order. */
export function missingAtCreation(documents: Pick<Document, 'category'>[]) {
  return REQUIRED_AT_CREATION.filter(p => !documents.some(d => d.category === p.category));
}

/** Id of the add button: where the form's error summary sends the user for a missing piece. */
export const DOCUMENTS_ADD_ID = 'dao-new-documents-add';

const NO_UPLOAD: UploadState = { isUploading: false, progress: undefined, errors: [], completedFiles: [], failedFiles: [] };

export const DocumentUploader = React.forwardRef<
  DocumentUploaderRef,
  DocumentUploaderProps & { disabled?: boolean; showMissing?: boolean }
>(({ documents, setDocuments, onError, disabled, showMissing }, ref) => {
  // Undefined outside a DocumentOwnershipProvider (null means no signed-in user)
  const currentUser = useOptionalCurrentUser();
  /** Files refused when picked, with the reason: shown until the next pick or until dismissed. */
  const [refused, setRefused] = useState<{ name: string; reason: string }[]>([]);
  const [files, setFiles] = useState<DocumentWithFile[]>([]);
  const [announce, setAnnounce] = useState('');

  // keep only the files whose document is still listed (the parent may reset the list)
  React.useEffect(() => {
    const kept = files.filter(f => documents.some(d => d.name === f.document.name));
    if (kept.length !== files.length) setFiles(kept);
  }, [documents, files]);

  const add = (picked: File[]) => {
    const taken = new Set(documents.map(d => d.name.toLowerCase()));
    const problems: { name: string; reason: string }[] = [];
    const accepted: DocumentWithFile[] = [];
    for (const file of picked) {
      const problem = taken.has(file.name.toLowerCase())
        ? 'Un fichier de ce nom est déjà joint. Retirez-le d’abord ou renommez le nouveau.'
        : fileProblem(file);
      if (problem) {
        problems.push({ name: file.name, reason: problem });
        continue;
      }
      taken.add(file.name.toLowerCase());
      accepted.push({
        file,
        document: {
          name: file.name,
          url: '#', // not stored yet: the API assigns the real location when the dossier is created
          size: file.size,
          type: file.type,
          category: creationPieceOf(file.name),
          uploadedBy: currentUser?.id,
        },
      });
    }
    setRefused(problems);
    if (problems.length > 0)
      onError?.(problems.map(p => ({ code: 'FILE_REFUSED', message: p.reason, userMessage: `${p.name} : ${p.reason}`, retryable: false })));
    if (accepted.length === 0) return;
    setFiles([...files, ...accepted]);
    setDocuments([...documents, ...accepted.map(a => a.document)]);
    // where each file was filed, for a screen reader (sighted users see the piece selected on its row)
    setAnnounce(accepted.map(a => `${a.file.name} classé dans ${pieceOf(a.document.category).label}`).join(' ; ') + '.');
  };

  const remove = (name: string) => {
    setDocuments(documents.filter(d => d.name !== name));
    setFiles(files.filter(f => f.document.name !== name));
    setAnnounce(`${name} retiré.`);
  };

  const move = (name: string, category: DocumentCategory) => {
    setDocuments(documents.map(d => (d.name === name ? { ...d, category } : d)));
    setFiles(files.map(f => (f.document.name === name ? { ...f, document: { ...f.document, category } } : f)));
  };

  React.useImperativeHandle(
    ref,
    () => ({
      // in the order of `documents`, so files and categories line up
      getFileObjects: () =>
        documents.map(d => files.find(f => f.document.name === d.name)?.file).filter((f): f is File => !!f),
      getFileByDocumentName: name => files.find(f => f.document.name === name)?.file,
      getDocumentCategories: () =>
        documents.filter(d => files.some(f => f.document.name === d.name)).map(d => d.category || 'Autre'),
      getDocumentsWithFiles: () => files,
      clearErrors: () => setRefused([]),
      // files are only sent with the dossier: nothing to retry or cancel here
      retryFailedUploads: () => undefined,
      cancelUpload: () => undefined,
      getUploadState: () => NO_UPLOAD,
    })
    // no dependency list: the handle is rebuilt every render, so the parent never calls a stale closure
  );

  const missing = missingAtCreation(documents);
  const signedOut = currentUser === null;

  return (
    <div className="space-y-3">
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      {signedOut && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> Vous devez être connecté pour joindre des documents.
        </p>
      )}

      <FileDropZone
        id={DOCUMENTS_ADD_ID}
        label="Ajouter des documents"
        disabled={signedOut || disabled}
        aria-describedby="dao-new-documents-help"
        onFiles={add}
      />
      <p id="dao-new-documents-help" className="text-sm text-muted-foreground">
        Chaque fichier est classé d’après son nom ; corrigez la pièce si besoin. Les fichiers sont envoyés à
        l’enregistrement du DAO.
      </p>

      {refused.length > 0 && (
        <div role="alert" className="rounded-md bg-destructive-subtle px-3 py-2 text-sm">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              {refused.length > 1 ? `${refused.length} fichiers non ajoutés` : 'Fichier non ajouté'}
            </p>
            <Button
              variant="ghost"
              size="icon"
              className="-my-1 h-8 w-8"
              aria-label="Fermer le message"
              onClick={() => setRefused([])}
            >
              <X />
            </Button>
          </div>
          <ul className="mt-1 space-y-1">
            {refused.map(r => (
              <li key={r.name} className="break-words [overflow-wrap:anywhere]">
                <span className="font-medium">{r.name}</span> : {r.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {documents.length > 0 && (
        <FileRowList aria-label="Documents joints">
          {documents.map(doc => (
            <FileRow
              key={doc.name}
              name={doc.name}
              size={doc.size}
              mime={doc.type}
              actions={
                <>
                  <Select
                    value={doc.category}
                    onValueChange={value => move(doc.name, value as DocumentCategory)}
                    disabled={disabled}
                  >
                    <SelectTrigger className="h-8 w-full min-w-0 sm:w-80" aria-label={`Pièce du dossier pour ${doc.name}`}>
                      <SelectValue placeholder="Choisir la pièce…" />
                    </SelectTrigger>
                    <SelectContent>
                      {CREATION_PIECES.map(p => (
                        <SelectItem key={p.category} value={p.category}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    title="Retirer"
                    aria-label={`Retirer ${doc.name}`}
                    onClick={() => remove(doc.name)}
                    disabled={disabled}
                  >
                    <X />
                  </Button>
                </>
              }
            />
          ))}
        </FileRowList>
      )}

      <div
        className={cn(
          'rounded-md bg-muted px-3 py-2 text-sm',
          showMissing && missing.length > 0 && 'ring-2 ring-inset ring-destructive'
        )}
      >
        <p className="font-medium">
          {missing.length === 0
            ? 'Toutes les pièces requises sont jointes.'
            : `Pièces requises pour soumettre : ${REQUIRED_AT_CREATION.length - missing.length} sur ${REQUIRED_AT_CREATION.length}`}
        </p>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2" aria-label="Pièces requises">
          {REQUIRED_AT_CREATION.map(p => {
            const there = !missing.includes(p);
            return (
              <li key={p.category} className="flex items-center gap-2">
                <span>{p.label}</span>
                {there ? (
                  <StatusBadge tone="success">Fourni</StatusBadge>
                ) : (
                  <StatusBadge tone="danger" icon={CircleDashed}>
                    Manquant
                  </StatusBadge>
                )}
              </li>
            );
          })}
        </ul>
        {missing.length > 0 && (
          <p className="mt-2 text-muted-foreground">
            Vous pouvez enregistrer un brouillon sans elles, et les ajouter ensuite depuis le dossier.
          </p>
        )}
      </div>
    </div>
  );
});

DocumentUploader.displayName = 'DocumentUploader';
