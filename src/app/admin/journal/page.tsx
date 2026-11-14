'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { useServerPage } from '@/hooks/use-server-page';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/shared/pagination';
import { LoadError } from '@/components/shared/load-error';
import { getAuditLogs, getAuditOperations, type AuditLogEntry } from '@/lib/data';
import { getRoleLabel } from '@/lib/role-labels';
import type { UserRole } from '@/lib/types';
import { PAGE_STACK } from '@/lib/page-frames';
import { Skeleton } from '@/components/ui/skeleton';
import { AuditTableSkeleton } from '@/components/ui/loading-skeletons';

/**
 * Audit journal (Admin): who did what on documents and accounts, newest first (GET /api/audit-logs). Workflow
 * decisions are in each dossier's Historique tab.
 */

const OPERATION_LABELS: Record<string, string> = {
  'Document.Upload': 'Document ajouté',
  'Document.Replace': 'Document remplacé',
  'Document.Update': 'Document modifié',
  'Document.Read': 'Document consulté',
  'Document.Delete': 'Document supprimé',
  'User.Create': 'Compte créé',
  'User.Update': 'Compte modifié',
  'User.Delete': 'Compte supprimé',
  'User.PasswordReset': 'Mot de passe réinitialisé',
  'User.AccessChange': 'Droits d’accès modifiés',
};

const CATEGORY_LABELS: Record<string, string> = { Document: 'Documents', Security: 'Comptes utilisateurs' };

const operationLabel = (op: string) => OPERATION_LABELS[op] ?? op;

/** The few fields of the event's metadata worth a glance (the rest stays in the database). */
function summary(entry: AuditLogEntry): string {
  if (!entry.metadata) return '';
  try {
    const m = JSON.parse(entry.metadata) as Record<string, unknown>;
    const parts: string[] = [];
    const change = (key: string, label: string) => {
      const v = m[key] as { before?: unknown; after?: unknown } | undefined;
      if (v && typeof v === 'object' && 'after' in v && v.after != null && v.before !== v.after)
        parts.push(`${label} : ${String(v.before ?? '—')} → ${String(v.after)}`);
    };
    change('role', 'rôle');
    change('isActive', 'actif');
    if (typeof m.role === 'string') parts.push(`rôle : ${getRoleLabel(m.role as UserRole)}`);
    if (typeof m.stage === 'string') parts.push(`étape : ${m.stage}`);
    if (typeof m.fileVersion === 'number') parts.push(`version ${m.fileVersion}`);
    return parts.join(' · ');
  } catch {
    return '';
  }
}

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

function JournalPage() {
  const [category, setCategory] = useState('all');
  const [operation, setOperation] = useState('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [operations, setOperations] = useState<string[]>([]);

  useEffect(() => {
    getAuditOperations().then(setOperations).catch(() => setOperations([]));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);
  // a new filter starts again from the first page
  useEffect(() => setPage(1), [category, operation, debounced, from, to, pageSize]);

  const fetchPage = useCallback(
    () => getAuditLogs({ category, operation, search: debounced, from, to, page, pageSize }),
    [category, operation, debounced, from, to, page, pageSize]
  );
  const { result, loading, error, reload } = useServerPage(fetchPage);

  const visibleOperations = useMemo(
    () => operations.filter(op => category === 'all' || (category === 'Document' ? op.startsWith('Document.') : op.startsWith('User.'))),
    [operations, category]
  );

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Journal d’audit"
        description="Qui a fait quoi sur les documents et les comptes utilisateurs. Les décisions du circuit de validation sont dans l’onglet Historique de chaque dossier."
      />

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <FormField label="Domaine">
            {control => (
              <Select value={category} onValueChange={v => { setCategory(v); setOperation('all'); }}>
                <SelectTrigger {...control}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous</SelectItem>
                  <SelectItem value="Document">Documents</SelectItem>
                  <SelectItem value="Security">Comptes utilisateurs</SelectItem>
                </SelectContent>
              </Select>
            )}
          </FormField>
          <FormField label="Opération">
            {control => (
              <Select value={operation} onValueChange={setOperation}>
                <SelectTrigger {...control}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes</SelectItem>
                  {visibleOperations.map(op => (
                    <SelectItem key={op} value={op}>
                      {operationLabel(op)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>
          {/* As on the list pages: a placeholder, not a hint above the field (it pushed this input below the others in the row) */}
          <FormField label="Recherche">
            <Input
              type="search"
              placeholder="E-mail de l’auteur, nom ou identifiant…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </FormField>
          <FormField label="Du">
            <Input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} />
          </FormField>
          <FormField label="Au">
            <Input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} />
          </FormField>
        </CardContent>
      </Card>

      {error ? (
        <LoadError title="Le journal n’a pas pu être chargé" onRetry={reload} />
      ) : !result ? (
        // First load: the table's shape, not an empty header row under "Chargement…"
        <Card>
          <CardContent>
            <Skeleton className="mb-3 h-4 w-28 rounded-full" />
            <AuditTableSkeleton />
          </CardContent>
        </Card>
      ) : result.items.length === 0 ? (
        <EmptyState icon={ScrollText} title="Aucun événement" description="Aucun événement ne correspond à ces critères." />
      ) : (
        <Card>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
              {`${result.total} événement${result.total > 1 ? 's' : ''}`}
            </p>
            <div className="overflow-x-auto">
              <Table aria-busy={loading}>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Auteur</TableHead>
                    <TableHead>Opération</TableHead>
                    <TableHead>Élément</TableHead>
                    <TableHead>Détails</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map(entry => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap">{dateTime.format(new Date(entry.timestamp))}</TableCell>
                      <TableCell>
                        <div>{entry.userName ?? entry.userEmail ?? entry.userId}</div>
                        {entry.userRole && (
                          <div className="text-xs text-muted-foreground">{getRoleLabel(entry.userRole as UserRole)}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div>{operationLabel(entry.operation)}</div>
                        <div className="text-xs text-muted-foreground">{CATEGORY_LABELS[entry.category] ?? entry.category}</div>
                      </TableCell>
                      <TableCell className="max-w-64 break-words">{entry.resourceName || entry.resourceId}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {entry.result !== 'Success' && <span className="font-medium text-destructive">{entry.result} </span>}
                        {summary(entry)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pagination
              page={page}
              pageSize={pageSize}
              total={result.total}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              loading={loading}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default withAuth(JournalPage, ['Admin']);
