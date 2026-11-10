'use client';

/**
 * A document's history: who deposited it, each file replacement (its versions), renames and moves between pieces,
 * and who read which version. Read from the API's audit log, so it says what was done, not what the page remembers.
 */

import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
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

const text = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined);
const number = (value: unknown): number | undefined => (typeof value === 'number' ? value : undefined);
const pieceLabel = (backend: unknown) => pieceOf(mapCategoryToFrontend(text(backend))).label;

/** What an event did, and the detail worth a second line. */
export function describeEvent(event: DocumentEvent, currentVersion: number): { title: string; detail?: string } {
  const details = event.details ?? {};
  switch (event.kind) {
    case 'upload': {
      const size = number(details.size);
      return { title: 'Fichier déposé', detail: ['Version 1', size !== undefined && formatSize(size)].filter(Boolean).join(' · ') };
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
      if (text(after.Name) && after.Name !== before.Name) changes.push(`Renommé : « ${text(before.Name) ?? '?'} » → « ${after.Name} »`);
      if (text(after.category) && after.category !== before.category)
        changes.push(`Changé de pièce : ${pieceLabel(before.category)} → ${pieceLabel(after.category)}`);
      if (typeof after.Description === 'string' && after.Description !== (text(before.Description) ?? ''))
        changes.push(after.Description ? `Libellé : « ${after.Description} »` : 'Libellé retiré');
      return changes.length > 0 ? { title: changes[0], detail: changes.slice(1).join(' · ') || undefined } : { title: 'Modifié' };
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
  onCloseAutoFocus,
}: {
  doc: DossierDocument;
  load: (doc: DossierDocument) => Promise<DocumentEvent[]>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const [events, setEvents] = React.useState<DocumentEvent[] | 'loading' | 'error'>('loading');
  const currentVersion = doc.fileVersion ?? 1;

  const fetchEvents = React.useCallback(() => {
    let current = true;
    setEvents('loading');
    load(doc).then(
      rows => current && setEvents(rows),
      () => current && setEvents('error')
    );
    return () => {
      current = false;
    };
  }, [doc, load]);
  React.useEffect(fetchEvents, [fetchEvents]);

  // documents deposited before events were recorded have no "deposit" line: the document itself says who and when
  const rows = React.useMemo(() => {
    if (!Array.isArray(events)) return [];
    const list = [...events];
    if (!list.some(e => e.kind === 'upload') && doc.createdAt)
      list.unshift({ kind: 'upload', at: doc.createdAt, userName: doc.uploaderName });
    return list.reverse(); // latest first
  }, [events, doc]);

  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle className="break-words [overflow-wrap:anywhere]">Historique de « {doc.name} »</DialogTitle>
        <DialogDescription>
          Version actuelle : {currentVersion}. Dépôt, remplacements, modifications et lectures, du plus récent au plus
          ancien.
        </DialogDescription>
      </DialogHeader>
      {events === 'loading' && (
        <LoadingRegion label="Chargement de l’historique" className="space-y-2">
          {[0, 1, 2].map(i => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </LoadingRegion>
      )}
      {events === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md bg-destructive-subtle px-3 py-2 text-sm">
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
          {rows.map((event, i) => {
            const { title, detail } = describeEvent(event, currentVersion);
            return (
              <li key={`${event.at}-${i}`} className="px-3 py-2 text-sm leading-5">
                <p className="break-words font-medium [overflow-wrap:anywhere]">{title}</p>
                {detail && <p className="break-words text-muted-foreground [overflow-wrap:anywhere]">{detail}</p>}
                <p className="text-xs text-muted-foreground">
                  {event.userName ?? 'Utilisateur inconnu'}
                  {event.userRole && ` (${event.userRole})`}
                  {formatDate(event.at) && ` · ${formatDate(event.at)}`}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </DialogContent>
  );
}
