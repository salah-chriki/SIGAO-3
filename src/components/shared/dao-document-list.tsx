'use client';

/**
 * A DAO's documents, read only (the « n fichiers » dialog of a project's DAO list). Same file rows, piece names and
 * download errors as the dossier's « Documents » section; reading, review and changes stay in the dossier itself,
 * which `daoHref` links to. A download here is not recorded as a required read: that is done in the dossier.
 */

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Download, Loader2, RefreshCw } from 'lucide-react';
import type { Document } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { createAuthHeaders } from '@/lib/auth-utils';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { DOSSIER_PIECES, pieceOf } from '@/lib/document-categories';
import { DocumentRowsSkeleton, LoadingRegion } from '@/components/ui/loading-skeletons';
import { FileRow, FileRowList } from '@/components/shared/file-upload';
import { downloadFailureMessage, fetchFile, saveBlob } from '@/components/shared/dao-documents-v2/preview-shared';

interface DaoDocumentListProps {
  /** Heading over the list; null when the container already names it (a dialog title). */
  title?: string | null;
  /** The DAO's documents; fetched for the DAO of the page's id when omitted. */
  documents?: Document[];
  /** The DAO's page, where its documents are read and managed. */
  daoHref?: string;
  /** The DAO (project id) whose documents to load when `documents` is not given; default: the page's /dao/[id] */
  daoId?: string;
}

const order = (d: Document) => DOSSIER_PIECES.findIndex(p => p.category === d.category);

const normalize = (docs: Document[]) =>
  docs
    .map(doc => ({ ...doc, category: doc.category ? mapCategoryToFrontend(doc.category) : 'Autre' }))
    // in dossier order: the required pieces first, as in the dossier
    .sort((a, b) => order(a) - order(b));

/** The DAO's documents, in dossier order; throws with the message to show when they can't be loaded. */
async function fetchDocuments(daoId: string | undefined): Promise<Document[]> {
  if (!daoId) throw new Error('Le DAO n’est pas indiqué dans l’adresse de la page.');
  const res = await fetch(`/api/documents/dao/${encodeURIComponent(daoId)}`, {
    credentials: 'include',
    headers: { 'content-type': 'application/json', ...createAuthHeaders() },
  });
  if (res.status === 401) throw new Error('Votre session a expiré : reconnectez-vous.');
  if (res.status === 403) throw new Error('Vous n’avez pas accès aux documents de ce DAO.');
  if (!res.ok) throw new Error('Le serveur n’a pas pu fournir la liste des documents.');
  const json = await res.json();
  return normalize(Array.isArray(json) ? json : (json?.data ?? []));
}

export function DaoDocumentList({
  title = 'Documents',
  documents: propDocuments,
  daoHref,
  daoId: propDaoId,
}: DaoDocumentListProps) {
  const params = useParams<{ id: string }>();
  const daoId = propDaoId ?? params?.id;
  // the answer for one DAO and attempt: while the current one has none, the list is loading
  const [loaded, setLoaded] = useState<{ key: string; documents: Document[] | null; error: string | null } | null>(
    null
  );
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState<string | null>(null);
  const { toast } = useToast();
  const key = `${daoId ?? ''}
${attempt}`;

  useEffect(() => {
    if (propDocuments) return;
    let live = true;
    fetchDocuments(daoId).then(
      documents => live && setLoaded({ key, documents, error: null }),
      e =>
        live &&
        setLoaded({
          key,
          documents: null,
          error: e instanceof TypeError ? 'La connexion a été interrompue.' : (e as Error).message,
        })
    );
    return () => {
      live = false;
    };
  }, [daoId, propDocuments, key]);

  const given = useMemo(() => (propDocuments ? normalize(propDocuments) : null), [propDocuments]);
  const current = loaded?.key === key ? loaded : null;
  const documents = given ?? current?.documents ?? null;
  const error = given ? null : (current?.error ?? null);

  const download = async (doc: Document) => {
    if (!doc.id) {
      toast({
        variant: 'destructive',
        title: 'Téléchargement impossible',
        description: 'Ce document n’a pas de fichier enregistré.',
      });
      return;
    }
    setDownloading(doc.id);
    try {
      saveBlob(await fetchFile({ id: doc.id }), doc.name);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Téléchargement impossible',
        description: downloadFailureMessage(e, doc.name),
      });
    } finally {
      setDownloading(null);
    }
  };

  const heading = title && <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>;

  return (
    <div className="space-y-2">
      {heading}
      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md bg-destructive-subtle px-3 py-2 text-sm"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span className="min-w-0 flex-1">Impossible de charger les documents. {error}</span>
          <Button size="sm" variant="outline" onClick={() => setAttempt(a => a + 1)}>
            <RefreshCw /> Réessayer
          </Button>
        </div>
      ) : documents === null ? (
        <LoadingRegion label="Chargement des documents">
          <DocumentRowsSkeleton count={3} />
        </LoadingRegion>
      ) : documents.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun document joint.</p>
      ) : (
        <FileRowList aria-label={title ?? 'Documents'}>
          {documents.map(doc => (
            <FileRow
              key={doc.id || doc.name}
              name={doc.name}
              size={doc.size}
              mime={doc.type}
              prefix={
                doc.description ? `${pieceOf(doc.category).label} · ${doc.description}` : pieceOf(doc.category).label
              }
              actions={
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title="Télécharger"
                  aria-label={`Télécharger ${doc.name}`}
                  disabled={downloading === doc.id}
                  onClick={() => void download(doc)}
                >
                  {downloading === doc.id ? <Loader2 className="animate-spin" /> : <Download />}
                </Button>
              }
            />
          ))}
        </FileRowList>
      )}
      {daoHref && (
        <Button asChild variant="link" size="sm" className="h-auto px-0">
          <Link href={daoHref}>
            Lire et gérer les documents dans le dossier <ArrowRight aria-hidden />
          </Link>
        </Button>
      )}
    </div>
  );
}
