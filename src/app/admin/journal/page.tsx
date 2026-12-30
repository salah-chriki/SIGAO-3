'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { LoadingGate } from '@/components/ui/loading-gate';
import { withAuth } from '@/hooks/withAuth';
import { useServerPage } from '@/hooks/use-server-page';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pagination } from '@/components/shared/pagination';
import { LoadError } from '@/components/shared/load-error';
import { getAuditLogs, getAuditOperations, type AuditLogEntry } from '@/lib/data';
import { getRoleLabel } from '@/lib/role-labels';
import type { UserRole } from '@/lib/types';
import { PAGE_STACK } from '@/lib/page-frames';
import { Skeleton } from '@/components/ui/skeleton';
import { AuditJournalPageSkeleton, AuditTableSkeleton } from '@/components/ui/loading-skeletons';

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
  'Consultation.Submit': 'Contribution envoyée',
  'Consultation.Review': 'Contribution examinée',
  'Consultation.Export': 'Contributions exportées',
  'Consultation.AttachmentDownload': 'Pièce jointe de contribution téléchargée',
  'Consultation.Delete': 'Contribution supprimée',
};

const CATEGORY_LABELS: Record<string, string> = {
  Document: 'Documents',
  Security: 'Comptes utilisateurs',
  Consultation: 'Consultation SIGAO',
};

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
    change('status', 'statut');
    change('reviewPriority', 'priorité');
    change('requirementRef', 'exigence');
    if (typeof m.reference === 'string') parts.push(String(m.reference));
    if (typeof m.items === 'number') parts.push(`${m.items} point${m.items > 1 ? 's' : ''}`);
    if (typeof m.count === 'number') parts.push(`${m.count} point${m.count > 1 ? 's' : ''}`);
    if (typeof m.role === 'string') parts.push(`rôle : ${getRoleLabel(m.role as UserRole)}`);
    if (typeof m.stage === 'string') parts.push(`étape : ${m.stage}`);
    if (typeof m.fileVersion === 'number') parts.push(`version ${m.fileVersion}`);
    return parts.join(' · ');
  } catch {
    return '';
  }
}

const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

/** Each filter's URL parameter, like the other lists: back from a dossier, a refresh or a shared link keeps them */
const JOURNAL_FILTER_PARAMS = {
  category: 'domaine',
  operation: 'operation',
  search: 'q',
  from: 'du',
  to: 'au',
} as const;
const JOURNAL_TEXT_FILTERS = ['search'] as const;

function JournalPage() {
  const {
    values: filters,
    applied,
    appliedKey,
    setFilter,
    setFilters,
    reset: resetFilters,
    activeCount,
    isFiltered,
  } = useUrlFilters({ params: JOURNAL_FILTER_PARAMS, text: JOURNAL_TEXT_FILTERS });
  const [operations, setOperations] = useState<string[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  // the date inputs are not selects: an unset one is the empty string, not 'all'
  const from = filters.from === ANY ? '' : filters.from;
  const to = filters.to === ANY ? '' : filters.to;

  useEffect(() => {
    getAuditOperations()
      .then(setOperations)
      .catch(() => setOperations([]));
  }, []);

  // A new filter starts again from the first page, in the same render (no fetch with the old page number)
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(appliedKey, total);
  const fetchPage = useCallback(
    () =>
      getAuditLogs({
        category: applied.category,
        operation: applied.operation,
        search: applied.search,
        from: applied.from === ANY ? '' : applied.from,
        to: applied.to === ANY ? '' : applied.to,
        page,
        pageSize,
      }),
    [applied, page, pageSize]
  );
  const { result, loading, error, reload } = useServerPage(fetchPage, settled);
  // the total of the last page loaded, which pulls an out-of-range page back (useUrlPaging)
  if (total !== (result?.total ?? null)) setTotal(result?.total ?? null);

  const visibleOperations = useMemo(
    () =>
      operations.filter(
        op =>
          filters.category === ANY ||
          op.startsWith(
            filters.category === 'Document'
              ? 'Document.'
              : filters.category === 'Consultation'
                ? 'Consultation.'
                : 'User.'
          )
      ),
    [operations, filters.category]
  );

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Journal d’audit"
        description="Qui a fait quoi sur les documents, les comptes utilisateurs et la consultation SIGAO. Les décisions du circuit de validation sont dans l’onglet Historique de chaque dossier."
      />

      <Card>
        <CardContent>
          <FilterBar
            label="Filtrer le journal"
            activeCount={activeCount}
            onReset={resetFilters}
            collapseOnPhone
            count={result && result.items.length > 0 && <ResultCount total={result.total} loading={loading} />}
          >
            {/* As on the list pages: a placeholder, not a hint above the field (it pushed this input below the others in the row) */}
            <FormField label="Recherche">
              <Input
                type="search"
                placeholder="E-mail de l’auteur, nom ou identifiant…"
                value={filters.search}
                onChange={e => setFilter('search', e.target.value)}
              />
            </FormField>
            <FormField label="Domaine">
              {control => (
                <Select
                  value={filters.category}
                  // the operations on offer follow the domain: the one chosen before may not belong to the new one
                  onValueChange={v => setFilters({ category: v, operation: ANY })}
                >
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Tous</SelectItem>
                    <SelectItem value="Document">Documents</SelectItem>
                    <SelectItem value="Security">Comptes utilisateurs</SelectItem>
                    <SelectItem value="Consultation">Consultation SIGAO</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField label="Opération">
              {control => (
                <Select value={filters.operation} onValueChange={v => setFilter('operation', v)}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>Toutes</SelectItem>
                    {/* the one the URL asks for stays offered while the list of operations is loading */}
                    {filters.operation !== ANY && !visibleOperations.includes(filters.operation) && (
                      <SelectItem value={filters.operation}>{operationLabel(filters.operation)}</SelectItem>
                    )}
                    {visibleOperations.map(op => (
                      <SelectItem key={op} value={op}>
                        {operationLabel(op)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField label="Du">
              <Input type="date" value={from} max={to || undefined} onChange={e => setFilter('from', e.target.value)} />
            </FormField>
            <FormField label="Au">
              <Input type="date" value={to} min={from || undefined} onChange={e => setFilter('to', e.target.value)} />
            </FormField>
          </FilterBar>
          {error ? (
            <LoadError title="Le journal n’a pas pu être chargé" onRetry={reload} />
          ) : !result ? (
            // First load: the table's shape, not an empty header row under "Chargement…"
            <AuditTableSkeleton />
          ) : result.items.length === 0 ? (
            <NoResults
              filtered={isFiltered}
              onReset={resetFilters}
              icon={ScrollText}
              emptyTitle="Aucun événement"
              emptyDescription="Les événements apparaîtront ici dès qu’un document ou un compte sera modifié."
              noMatchDescription="Aucun événement ne correspond à ces critères. Modifiez-les ou réinitialisez-les."
            />
          ) : (
            <>
              <Table aria-busy={loading} containerClassName="rounded-md border" scrollLabel="Journal d’audit">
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
                          <div className="text-xs text-muted-foreground">
                            {getRoleLabel(entry.userRole as UserRole)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div>{operationLabel(entry.operation)}</div>
                        <div className="text-xs text-muted-foreground">
                          {CATEGORY_LABELS[entry.category] ?? entry.category}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-64 break-words">{entry.resourceName || entry.resourceId}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {entry.result !== 'Success' && (
                          <span className="font-medium text-destructive">{entry.result} </span>
                        )}
                        {summary(entry)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={result.total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                loading={loading}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const AuthedJournalPage = withAuth(JournalPage, ['Admin']);

// useSearchParams (the filters and the page live in the URL) needs a Suspense boundary
export default function JournalRoute() {
  return (
    <Suspense fallback={<AuditJournalPageSkeleton />}>
      <LoadingGate skeleton={<AuditJournalPageSkeleton />}>
        <AuthedJournalPage />
      </LoadingGate>
    </Suspense>
  );
}
