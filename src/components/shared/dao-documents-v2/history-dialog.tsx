'use client';

/**
 * A document's history: who deposited it, each file replacement (its versions), renames and moves between pieces,
 * and who read which version. Read from the API's audit log, so it says what was done, not what the page remembers.
 */

import * as React from 'react';
import { AlertCircle, Download, Loader2, RefreshCw } from 'lucide-react';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { Button } from '@/components/ui/button';
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingRegion } from '@/components/ui/loading-skeletons';
import { pieceOf } from '@/lib/document-categories';
import { mapCategoryToFrontend } from '@/lib/document-category-mapping';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { ProjectStage } from '@/lib/types';
import type { DocumentEvent, DossierDocument } from './use-dao-documents';
import { formatDate, formatSize } from './file-kinds';
import { fetchVersionFile, fetchVersions, type DocumentVersions } from '@/hooks/use-dao-reviews';
import type { VersionReview } from '@/lib/document-review';
import { ReviewBadge } from './review-parts';
import { saveBlob } from './preview-dialog';

const text = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const number = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);
const pieceLabel = (backend: unknown) => pieceOf(mapCategoryToFrontend(text(backend))).label;

/** What an event did, and the detail worth a second line. */
export function describeEvent(event: DocumentEvent, currentVersion: number): { title: string; detail?: string } {
  const details = event.details ?? {};
  switch (event.kind) {
    case 'upload': {
      const size = number(details.size);
      return {
        title: 'Fichier déposé',
        detail: ['Version 1', size !== undefined && formatSize(size)].filter(Boolean).join(' · '),
      };
    }
    case 'replace': {
      const previous = text(details.previousName);
      const size = number(details.previousSize);
      return {
        title: `Fichier remplacé : version ${event.fileVersion ?? '?'}`,
        detail: previous ? `Remplace « ${previous} »${size !== undefined ? ` (${formatSize(size)})` : ''}` : undefined,
      };
    }
    case 'update': {
      const before = (details.before ?? {}) as Record<string, unknown>;
      const after = (details.after ?? {}) as Record<string, unknown>;
      const changes: string[] = [];
      if (text(after.Name) && after.Name !== before.Name)
        changes.push(`Renommé : « ${text(before.Name) ?? '?'} » → « ${after.Name} »`);
      if (text(after.category) && after.category !== before.category)
        changes.push(`Changé de pièce : ${pieceLabel(before.category)} → ${pieceLabel(after.category)}`);
      if (typeof after.Description === 'string' && after.Description !== (text(before.Description) ?? ''))
        changes.push(after.Description ? `Libellé : « ${after.Description} »` : 'Libellé retiré');
      return changes.length > 0
        ? { title: changes[0], detail: changes.slice(1).join(' · ') || undefined }
        : { title: 'Modifié' };
    }
    case 'read': {
      const version = event.fileVersion ?? undefined;
      const stage = text(details.stage);
      return {
        title: details.method === 'download' ? 'Lu (téléchargé)' : 'Lu (aperçu)',
        detail: [
          version !== undefined && `Version ${version}${version < currentVersion ? ', remplacée depuis' : ''}`,
          stage && `Étape ${STAGE_DISPLAY_NAMES[stage as ProjectStage] ?? stage}`,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
  }
}

export function HistoryDialog({
  doc,
  load,
  decisions = [],
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  load: (doc: DossierDocument) => Promise<DocumentEvent[]>;
  /** every review decision on the document, any version (document versions, step 5) */
  decisions?: VersionReview[];
  onCloseAutoFocus: (e: Event) => void;
}) {
  // the answer for one document, loader and attempt: while the current one has none, the history is loading
  const [attempt, setAttempt] = React.useState(0);
  const [loaded, setLoaded] = React.useState<{
    doc: DossierDocument;
    load: typeof load;
    attempt: number;
    events: DocumentEvent[] | 'error';
  } | null>(null);
  const events =
    loaded && loaded.doc === doc && loaded.load === load && loaded.attempt === attempt ? loaded.events : 'loading';
  const fetchEvents = () => setAttempt(a => a + 1);
  const currentVersion = doc.fileVersion ?? 1;

  React.useEffect(() => {
    let current = true;
    load(doc).then(
      rows => current && setLoaded({ doc, load, attempt, events: rows }),
      () => current && setLoaded({ doc, load, attempt, events: 'error' })
    );
    return () => {
      current = false;
    };
  }, [doc, load, attempt]);

  // documents deposited before events were recorded have no "deposit" line: the document itself says who and when
  const rows = React.useMemo(() => {
    if (!Array.isArray(events)) return [];
    const list = [...events];
    if (!list.some(e => e.kind === 'upload') && doc.createdAt)
      list.unshift({ kind: 'upload', at: doc.createdAt, userName: doc.uploaderName });
    return list.reverse(); // latest first
  }, [events, doc]);
  const { visible, remaining, more } = useShowMore(rows, 10, doc.id);

  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="break-words [overflow-wrap:anywhere]">Historique de « {doc.name} »</DialogTitle>
        <DialogDescription>
          {currentVersion > 1 ? `${currentVersion} versions du fichier. ` : 'Une seule version du fichier. '}
          Puis chaque dépôt, remplacement, modification et lecture, du plus récent au plus ancien.
        </DialogDescription>
      </DialogHeader>
      <VersionsSection doc={doc} decisions={decisions} />
      <h3 className="text-sm font-semibold">Événements</h3>
      {events === 'loading' && (
        <LoadingRegion label="Chargement de l’historique" className="space-y-2">
          {[0, 1, 2].map(i => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </LoadingRegion>
      )}
      {events === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md bg-destructive-subtle px-3 py-2 text-sm"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span className="min-w-0 flex-1">Impossible de charger l’historique.</span>
          <Button size="sm" variant="outline" onClick={fetchEvents}>
            <RefreshCw /> Réessayer
          </Button>
        </div>
      )}
      {Array.isArray(events) && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">Aucun événement enregistré pour ce document.</p>
      )}
      {rows.length > 0 && (
        <ol className="divide-y rounded-md border">
          {visible.map((event, i) => {
            const { title, detail } = describeEvent(event, currentVersion);
            return (
              <li key={`${event.at}-${i}`} className="px-3 py-2 text-sm leading-5">
                <p className="break-words font-medium [overflow-wrap:anywhere]">{title}</p>
                {detail && <p className="break-words text-muted-foreground [overflow-wrap:anywhere]">{detail}</p>}
                <p className="text-xs text-muted-foreground">
                  {event.userName ?? 'Utilisateur inconnu'}
                  {/* the name usually carries the service already: « (Service Technique) (ST) » said it twice */}
                  {event.userRole && !event.userName?.includes('(') && ` (${event.userRole})`}
                  {formatDate(event.at) && ` · ${formatDate(event.at)}`}
                </p>
              </li>
            );
          })}
        </ol>
      )}
      <ShowMoreButton remaining={remaining} onClick={more} label="événements" />
    </DialogContent>
  );
}

/**
 * Every file the document has had, with its SHA-256, who put it there, the decisions on it, and its download. Files
 * replaced before 16/11/2026 were deleted by the old replace: the list says where it starts.
 */
function VersionsSection({ doc, decisions }: { doc: DossierDocument; decisions: VersionReview[] }) {
  // the answer for one document and attempt: while the current one has none, the versions are loading
  const [attempt, setAttempt] = React.useState(0);
  const [loaded, setLoaded] = React.useState<{ key: string; data: DocumentVersions | 'error' } | null>(null);
  const key = `${doc.id}
${attempt}`;
  const data = loaded?.key === key ? loaded.data : 'loading';
  const [busy, setBusy] = React.useState<number | null>(null);
  const [failed, setFailed] = React.useState<{ version: number; message: string } | null>(null);

  const fetchData = () => setAttempt(a => a + 1);
  React.useEffect(() => {
    let current = true;
    fetchVersions(doc.id).then(
      d => current && setLoaded({ key, data: d }),
      () => current && setLoaded({ key, data: 'error' })
    );
    return () => {
      current = false;
    };
  }, [doc.id, key]);

  return (
    <section aria-labelledby="doc-versions-title" className="grid gap-2">
      <h3 id="doc-versions-title" className="text-sm font-semibold">
        Versions
      </h3>
      {data === 'loading' && (
        <LoadingRegion label="Chargement des versions">
          <Skeleton className="h-12 w-full" />
        </LoadingRegion>
      )}
      {data === 'error' && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md bg-destructive-subtle px-3 py-2 text-sm"
        >
          <span className="min-w-0 flex-1">Impossible de charger les versions.</span>
          <Button size="sm" variant="outline" onClick={fetchData}>
            <RefreshCw /> Recharger les versions
          </Button>
        </div>
      )}
      {typeof data === 'object' && (
        <>
          {data.earliestKept !== null && data.earliestKept > 1 && (
            <p className="text-sm text-muted-foreground">
              {data.earliestKept === 2 ? 'La version 1 n’a' : `Les versions 1 à ${data.earliestKept - 1} n’ont`} pas été
              conservée{data.earliestKept > 2 ? 's' : ''} : elle{data.earliestKept > 2 ? 's ont' : ' a'} été remplacée
              {data.earliestKept > 2 ? 's' : ''} avant la mise en place des versions (16/11/2026).
            </p>
          )}
          <ol className="divide-y rounded-md border">
            {[...data.versions].reverse().map(v => {
              const onThis = decisions.filter(r => r.version === v.number);
              return (
                <li key={v.number} className="px-3 py-2 text-sm leading-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      Version {v.number}
                      {v.current ? (
                        <span className="text-xs font-normal text-muted-foreground">(actuelle)</span>
                      ) : (
                        <ReviewBadge state="superseded" />
                      )}
                    </p>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2"
                      disabled={busy === v.number}
                      aria-label={`Télécharger la version ${v.number}`}
                      onClick={async () => {
                        setBusy(v.number);
                        setFailed(null);
                        try {
                          saveBlob(await fetchVersionFile(doc.id, v.number), v.fileName);
                        } catch (e) {
                          setFailed({
                            version: v.number,
                            message:
                              (e as Error)?.message === '404'
                                ? 'Le fichier de cette version est introuvable sur le serveur.'
                                : 'Le téléchargement a échoué (connexion ou serveur). Réessayez.',
                          });
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      {busy === v.number ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
                    </Button>
                  </div>
                  <p className="break-words text-muted-foreground [overflow-wrap:anywhere]">
                    {v.fileName} · {formatSize(v.size)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {v.uploadedByName ?? 'Auteur inconnu'}
                    {formatDate(v.recordedAt) && ` · ${formatDate(v.recordedAt)}`}
                    {v.backfilled && ' · reconstituée'}
                  </p>
                  {v.sha256 && (
                    // proof that the file is unchanged: useful in a dispute, noise otherwise, so folded
                    <details className="text-xs text-muted-foreground">
                      <summary className="w-fit cursor-pointer rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        Empreinte SHA-256
                      </summary>
                      <p className="mt-1 select-all break-all font-mono">{v.sha256}</p>
                    </details>
                  )}
                  {onThis.length > 0 && (
                    <ul className="mt-1 space-y-1">
                      {onThis.map(r => (
                        <li key={r.id} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <ReviewBadge state={r.decision} />
                          {STAGE_DISPLAY_NAMES[r.stage as ProjectStage] ?? r.stage}
                          {r.reviewerName && ` · ${r.reviewerName}`}
                          {formatDate(r.at) && ` · ${formatDate(r.at)}`}
                        </li>
                      ))}
                    </ul>
                  )}
                  {failed?.version === v.number && (
                    <p role="alert" className="text-xs text-destructive">
                      {failed.message}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
