'use client';

/**
 * The archive of a dossier past contractualisation (document versions, step 4–5): when it was frozen, its retention
 * category, the manifest (every version with its SHA-256, every decision) to download, a check that every file is
 * unchanged, the documents withdrawn before the freeze, and the legal hold (administrators).
 */

import * as React from 'react';
import { AlertCircle, Archive, Download, Loader2, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { createAuthHeaders } from '@/lib/auth-utils';
import { cn } from '@/lib/utils';
import { formatDate } from './file-kinds';
import { saveBlob } from './preview-dialog';

interface ManifestVersion {
  number: number;
  fileName: string;
  sha256?: string | null;
}

interface ManifestDocument {
  id: string;
  name: string;
  withdrawn?: { at: string; by?: string | null; reason?: string | null } | null;
  versions: ManifestVersion[];
}

interface ArchiveView {
  archived: boolean;
  frozenAt?: string | null;
  retentionCategory?: string | null;
  manifestSha256?: string | null;
  backfilled?: boolean | null;
  legalHold: boolean;
  legalHoldReason?: string | null;
  legalHoldAt?: string | null;
  manifest: { documents: ManifestDocument[] };
}

interface Check {
  intact: boolean;
  manifestIntact: boolean;
  problems: number;
  checkedAt: string;
  files: { documentId: string; name: string; version: number; status: 'ok' | 'mismatch' | 'missing' | 'unhashed' }[];
}

const RETENTION_LABELS: Record<string, string> = {
  marche: 'Marché conclu',
  appel_infructueux: 'Appel d’offres infructueux',
};

const STATUS_LABELS: Record<Check['files'][number]['status'], string> = {
  ok: 'identique',
  mismatch: 'modifié depuis l’archivage',
  missing: 'introuvable',
  unhashed: 'sans empreinte enregistrée',
};

async function get(url: string): Promise<Response> {
  return fetch(url, { credentials: 'include', headers: createAuthHeaders() });
}

async function fetchArchive(projectId: string): Promise<ArchiveView> {
  const res = await get(`/api/archive/${encodeURIComponent(projectId)}`);
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()).data as ArchiveView;
}

export function ArchivePanel({ projectId, role, className }: { projectId: string; role: string; className?: string }) {
  // the answer for one dossier and attempt: while the current one has none, the archive is loading
  const [attempt, setAttempt] = React.useState(0);
  const [loaded, setLoaded] = React.useState<{ key: string; view: ArchiveView | 'error' } | null>(null);
  const key = `${projectId}
${attempt}`;
  const view = loaded?.key === key ? loaded.view : 'loading';
  const load = () => setAttempt(a => a + 1);
  const [check, setCheck] = React.useState<Check | 'running' | 'error' | null>(null);
  const [downloading, setDownloading] = React.useState(false);
  const [holdOpen, setHoldOpen] = React.useState(false);

  React.useEffect(() => {
    let current = true;
    fetchArchive(projectId).then(
      view => current && setLoaded({ key, view }),
      () => current && setLoaded({ key, view: 'error' })
    );
    return () => {
      current = false;
    };
  }, [projectId, key]);

  if (view === 'loading') return null;
  if (view === 'error')
    return (
      <p role="alert" className={cn('flex items-center gap-2 text-sm text-destructive', className)}>
        <AlertCircle className="h-4 w-4" aria-hidden /> Impossible de charger l’archive du dossier.
        <Button size="sm" variant="outline" onClick={() => load()}>
          <RefreshCw /> Réessayer
        </Button>
      </p>
    );
  if (!view.archived) return null;

  const withdrawn = view.manifest.documents.filter(d => d.withdrawn);

  return (
    <section aria-labelledby="dao-archive-title" className={cn('rounded-md border bg-muted px-3 py-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 id="dao-archive-title" className="flex items-center gap-2 text-sm font-semibold">
            <Archive className="h-4 w-4" aria-hidden /> Dossier archivé
            {view.legalHold && (
              <StatusBadge tone="warning" icon={ShieldAlert}>
                Gel juridique
              </StatusBadge>
            )}
          </h4>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            Archivé le {formatDate(view.frozenAt ?? '')}
            {view.backfilled && ' (reconstitué)'} ·{' '}
            {RETENTION_LABELS[view.retentionCategory ?? ''] ?? view.retentionCategory}. Les documents ne peuvent plus
            être modifiés ; rien n’est supprimé par SIGAO.
          </p>
          {view.manifestSha256 && (
            <p
              className="mt-1 break-all font-mono text-xs text-muted-foreground"
              title="Empreinte SHA-256 du manifeste"
            >
              SHA-256 : {view.manifestSha256}
            </p>
          )}
          {view.legalHold && view.legalHoldReason && (
            <p className="mt-1 text-sm">Gel juridique : {view.legalHoldReason}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={downloading}
            onClick={async () => {
              setDownloading(true);
              try {
                const res = await get(`/api/archive/${encodeURIComponent(projectId)}/manifest`);
                if (!res.ok) throw new Error(String(res.status));
                const name =
                  /filename="?([^";]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'sigao-archive.json';
                saveBlob(await res.blob(), name);
              } finally {
                setDownloading(false);
              }
            }}
          >
            {downloading ? <Loader2 className="animate-spin" /> : <Download />} Manifeste
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={check === 'running'}
            onClick={async () => {
              setCheck('running');
              try {
                const res = await get(`/api/archive/${encodeURIComponent(projectId)}/verify`);
                if (!res.ok) throw new Error(String(res.status));
                setCheck((await res.json()).data as Check);
              } catch {
                setCheck('error');
              }
            }}
          >
            {check === 'running' ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Vérifier l’intégrité
          </Button>
          {role === 'Admin' && (
            <Button size="sm" variant="outline" onClick={() => setHoldOpen(o => !o)} aria-expanded={holdOpen}>
              {view.legalHold ? 'Lever le gel' : 'Gel juridique'}
            </Button>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {check === 'error' && <p className="mt-2 text-sm text-destructive">La vérification a échoué. Réessayez.</p>}
        {check && typeof check === 'object' && (
          <div className="mt-2 text-sm leading-5">
            {check.intact ? (
              <StatusBadge tone="success">
                Intègre : {check.files.length} {check.files.length > 1 ? 'fichiers identiques' : 'fichier identique'} à
                l’archivage
              </StatusBadge>
            ) : (
              <>
                <StatusBadge tone="danger">
                  {check.problems} problème{check.problems > 1 ? 's' : ''}
                  {!check.manifestIntact && ' · manifeste modifié'}
                </StatusBadge>
                <ul className="mt-1 list-disc pl-5">
                  {check.files
                    .filter(f => f.status !== 'ok')
                    .map(f => (
                      <li key={`${f.documentId}-${f.version}`}>
                        {f.name} (version {f.version}) : {STATUS_LABELS[f.status]}
                      </li>
                    ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>

      {holdOpen && role === 'Admin' && (
        <LegalHoldForm
          projectId={projectId}
          hold={!view.legalHold}
          onDone={() => {
            setHoldOpen(false);
            load();
          }}
        />
      )}

      {withdrawn.length > 0 && (
        <div className="mt-3">
          <h5 className="text-xs font-semibold text-muted-foreground">Documents retirés</h5>
          <ul className="mt-1 divide-y rounded-md border bg-card">
            {withdrawn.map(d => (
              <li key={d.id} className="px-3 py-2 text-sm leading-5">
                <p className="break-words font-medium [overflow-wrap:anywhere]">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  Retiré {d.withdrawn?.by ? `par ${d.withdrawn.by} ` : ''}le {formatDate(d.withdrawn?.at ?? '')}
                  {d.withdrawn?.reason && ` : ${d.withdrawn.reason}`}
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {d.versions.map(v => (
                    <ArchivedVersionButton key={v.number} projectId={projectId} documentId={d.id} version={v} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ArchivedVersionButton({
  projectId,
  documentId,
  version,
}: {
  projectId: string;
  documentId: string;
  version: ManifestVersion;
}) {
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      className="h-8 px-2"
      disabled={busy}
      aria-label={`Télécharger la version ${version.number} de ${version.fileName}`}
      onClick={async () => {
        setBusy(true);
        setFailed(false);
        try {
          const res = await get(
            `/api/archive/${encodeURIComponent(projectId)}/documents/${encodeURIComponent(documentId)}/versions/${version.number}/download`
          );
          if (!res.ok) throw new Error(String(res.status));
          saveBlob(await res.blob(), version.fileName);
        } catch {
          setFailed(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Download />} v{version.number}
      {failed && <span className="text-destructive"> (introuvable)</span>}
    </Button>
  );
}

function LegalHoldForm({ projectId, hold, onDone }: { projectId: string; hold: boolean; onDone: () => void }) {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <form
      className="mt-3 grid gap-2 rounded-md border bg-card p-3"
      onSubmit={async e => {
        e.preventDefault();
        if (reason.trim().length < 5) return setError('Indiquez le motif (5 caractères au moins).');
        setBusy(true);
        try {
          const res = await fetch(`/api/archive/${encodeURIComponent(projectId)}/legal-hold`, {
            method: 'PUT',
            credentials: 'include',
            headers: { 'content-type': 'application/json', ...createAuthHeaders() },
            body: JSON.stringify({ hold, reason: reason.trim() }),
          });
          if (!res.ok) {
            const json = await res.json().catch(() => null);
            return setError(json?.error?.message ?? 'Le gel juridique n’a pas été enregistré.');
          }
          onDone();
        } catch {
          setError('Connexion perdue : le gel juridique n’a pas été enregistré.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <FormField
        label={hold ? 'Motif du gel juridique' : 'Motif de la levée du gel'}
        hint="Aucune élimination n’est possible tant que le gel est actif."
        required
        error={error ?? undefined}
      >
        <Textarea
          rows={2}
          maxLength={1000}
          value={reason}
          onChange={e => (setReason(e.target.value), setError(null))}
        />
      </FormField>
      <Button type="submit" size="sm" className="justify-self-start" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} {hold ? 'Activer le gel' : 'Lever le gel'}
      </Button>
    </form>
  );
}
