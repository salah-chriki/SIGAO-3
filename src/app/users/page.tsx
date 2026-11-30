'use client';

import { cn } from '@/lib/utils';
import { Suspense, useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { categorizeError } from '@/lib/error-handling';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import type { User } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Edit, Trash2, KeyRound } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RoleBadge, StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { PageHeader } from '@/components/ui/page-header';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';
import { UsersPageSkeleton } from '@/components/ui/loading-skeletons';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { ALL_USER_ROLES, hasUserPermission } from '@/lib/user-permissions';
import { getRoleLabel } from '@/lib/role-labels';
import { getUsersPage } from '@/lib/data';
import { useUrlPaging } from '@/hooks/use-url-paging';
import { useServerPage } from '@/hooks/use-server-page';
import { Pagination } from '@/components/shared/pagination';
import { useUrlFilters, ANY } from '@/hooks/use-url-filters';
import { FilterBar, NoResults, ResultCount } from '@/components/shared/list-filters';
import { LoadError } from '@/components/shared/load-error';
import { logger } from '@/lib/logger';
import { PAGE_STACK } from '@/lib/page-frames';

/** Each filter's URL parameter */
const USER_FILTER_PARAMS = {
  search: 'q',
  role: 'role',
  directionId: 'direction',
  divisionId: 'division',
  status: 'statut',
} as const;
const USER_TEXT_FILTERS = ['search'] as const;

/**
 * The account states (SIGAO-API Utilities/AccountStatus). A user can be in several (locked and asked to change their
 * password): the filter finds each, the row shows the most blocking one.
 */
const ACCOUNT_STATUSES: { value: string; label: string; tone: StatusTone }[] = [
  { value: 'active', label: 'Actif', tone: 'success' },
  { value: 'inactive', label: 'Désactivé', tone: 'neutral' },
  { value: 'locked', label: 'Verrouillé', tone: 'danger' },
  { value: 'password', label: 'Mot de passe à changer', tone: 'warning' },
  { value: 'never', label: 'Jamais connecté', tone: 'info' },
];

function AccountStatusBadge({ status }: { status?: string }) {
  const known = ACCOUNT_STATUSES.find(s => s.value === status);
  if (!known || known.value === 'active') return null;
  return (
    <StatusBadge tone={known.tone} className="mt-1 w-fit">
      {known.label}
    </StatusBadge>
  );
}

function UsersPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { showSuccess } = useErrorHandler();
  // only what the page reads: the background refresh of the full user list must not re-render it
  const user = useAuthStore(state => state.user);
  const fetchUsers = useAuthStore(state => state.fetchUsers);
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const hasHydrated = useHasHydrated();
  const canManageUsers = hasUserPermission(user, 'ManageUsers');

  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  // The filters live in the URL (?q=&role=&direction=&division=): back from editing a user, a refresh or a shared
  // link shows the same list. The search box applies 300 ms after the last keystroke, the selects at once.
  const {
    values: filters,
    applied,
    appliedKey,
    setFilter,
    setFilters,
    reset: resetFilters,
    activeCount,
    isFiltered,
  } = useUrlFilters({ params: USER_FILTER_PARAMS, text: USER_TEXT_FILTERS });

  // Divisions of the chosen direction only, so the two filters can't be combined into an empty list
  const availableDivisions = useMemo(
    () =>
      divisions.filter(
        d => d.id === filters.divisionId || filters.directionId === ANY || d.directionId === filters.directionId
      ),
    [divisions, filters.directionId, filters.divisionId]
  );
  const setDirection = (value: string) => {
    const division = divisions.find(d => d.id === filters.divisionId);
    const keepDivision = value === ANY || !division || division.directionId === value;
    setFilters(keepDivision ? { directionId: value } : { directionId: value, divisionId: ANY });
  };

  // The list is filtered and paged on the server
  const [total, setTotal] = useState<number | null>(null);
  const { page, pageSize, setPage, setPageSize, settled } = useUrlPaging(appliedKey, total);
  const fetchPage = useCallback(
    () =>
      getUsersPage({
        search: applied.search,
        role: applied.role,
        directionId: applied.directionId,
        divisionId: applied.divisionId,
        status: applied.status,
        page,
        pageSize,
      }),
    [applied, page, pageSize]
  );
  const { result, loading: pageLoading, error: pageError, reload } = useServerPage(fetchPage, settled);
  const pageUsers = result?.items ?? [];
  // the total of the last page loaded, which pulls an out-of-range page back (useUrlPaging)
  if (total !== (result?.total ?? null)) setTotal(result?.total ?? null);

  // Non-managers are sent away; the store's full list is refreshed for the pages that read it (not awaited: the
  // list below has its own request)
  useEffect(() => {
    if (!hasHydrated) return;
    if (user && !canManageUsers) {
      router.replace('/unauthorized');
      return;
    }
    fetchUsers().catch(error => logger.error('Error fetching users:', error));
  }, [fetchUsers, hasHydrated, user, canManageUsers, router]);

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;

    try {
      const { deleteUser } = useAuthStore.getState();
      await deleteUser(deletingUser.id);
      await fetchUsers(); // Re-fetch users to update the store
      reload();
      showSuccess('Utilisateur supprimé', `${deletingUser.fullName} a été supprimé.`);
      return true;
    } catch (error) {
      logger.error('Error deleting user:', error);
      const errorDetails = categorizeError(error); // one toast, with the API's reason
      toast({
        variant: 'destructive',
        title: 'Suppression impossible',
        description: errorDetails.userMessage,
      });
      // Keep the dialog open so the deletion can be retried
      return false;
    }
    // The dialog clears deletingUser when it closes, after its closing animation has started
  };

  // The confirmation before deleting an account, around its trigger (the table's icon or the phone card's button)
  const deleteDialog = (u: User, trigger: React.ReactNode) => (
    <AlertDialog onOpenChange={open => !open && setDeletingUser(null)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer {deletingUser?.fullName ?? u.fullName} ?</AlertDialogTitle>
          <AlertDialogDescription>
            Son compte sera définitivement supprimé et il ne pourra plus se connecter. Cette action est irréversible.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleDeleteConfirm}>
            Supprimer l’utilisateur
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  // Show loading skeleton while data is being fetched
  if (!hasHydrated) {
    return <UsersPageSkeleton canManage={canManageUsers} />;
  }

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Utilisateurs"
        titleAddon={
          <span className="text-2xl font-normal text-muted-foreground md:text-3xl">({total ?? pageUsers.length})</span>
        }
        description="Tous les utilisateurs du système. Utilisez les filtres pour affiner la liste."
        actions={
          canManageUsers ? (
            <>
              <Button asChild variant="outline">
                <Link href="/users/reset-password">
                  <KeyRound aria-hidden="true" /> Réinitialiser un mot de passe
                </Link>
              </Button>
              <Button asChild>
                <Link href="/users/manage">
                  <PlusCircle aria-hidden="true" /> Créer un utilisateur
                </Link>
              </Button>
            </>
          ) : undefined
        }
      />
      <Card>
        <CardContent>
          <FilterBar label="Filtrer les utilisateurs" activeCount={activeCount} onReset={resetFilters} collapseOnPhone>
            <div className="grid gap-2 flex-1 md:min-w-56">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                type="search"
                placeholder="Nom ou e-mail…"
                value={filters.search}
                onChange={e => setFilter('search', e.target.value)}
              />
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="role-filter">Rôle</Label>
              <Select value={filters.role} onValueChange={value => setFilter('role', value)}>
                <SelectTrigger id="role-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les rôles</SelectItem>
                  {ALL_USER_ROLES.map(role => (
                    <SelectItem key={role} value={role}>
                      {getRoleLabel(role)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="direction-filter">Direction</Label>
              <Select value={filters.directionId} onValueChange={setDirection}>
                <SelectTrigger id="direction-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les directions</SelectItem>
                  {directions.map(dir => (
                    <SelectItem key={dir.id} value={dir.id}>
                      {dir.abbreviation}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="division-filter">Division</Label>
              <Select value={filters.divisionId} onValueChange={value => setFilter('divisionId', value)}>
                <SelectTrigger id="division-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les divisions</SelectItem>
                  {availableDivisions.map(div => (
                    <SelectItem key={div.id} value={div.id}>
                      {div.abbreviation}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="status-filter">Statut du compte</Label>
              <Select value={filters.status} onValueChange={value => setFilter('status', value)}>
                <SelectTrigger id="status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {ACCOUNT_STATUSES.map(s => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FilterBar>
          {pageError ? (
            <div className="mb-4">
              <LoadError title="La liste des utilisateurs n’a pas pu être chargée" onRetry={reload} />
            </div>
          ) : null}
          {isFiltered && <ResultCount total={total} loading={pageLoading} />}
          {result && pageUsers.length === 0 ? (
            <NoResults
              filtered={isFiltered}
              onReset={resetFilters}
              emptyTitle="Aucun utilisateur"
              noMatchDescription="Aucun utilisateur ne correspond à ces filtres. Modifiez-les ou réinitialisez-les."
            />
          ) : (
            <>
              {/* Phones: one card per account instead of a five-column table in a small scrolling box */}
              <ul aria-label="Liste des utilisateurs" className="space-y-3 md:hidden" aria-busy={pageLoading}>
                {pageUsers.map(u => {
                  const isSelf = user && u.id === user.id;
                  return (
                    <li key={u.id} className="space-y-2 rounded-md border p-4 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <span className="font-medium">{u.fullName}</span>
                        <RoleBadge>{getRoleLabel(u.role)}</RoleBadge>
                      </div>
                      <AccountStatusBadge status={u.accountStatus} />
                      <p className="break-all text-muted-foreground">{u.email}</p>
                      {u.directionAbbreviation && (
                        <p className="text-muted-foreground">
                          {u.directionAbbreviation}
                          {u.divisionAbbreviation && ` > ${u.divisionAbbreviation}`}
                        </p>
                      )}
                      {isSelf ? (
                        <Button variant="link" size="sm" className="h-auto px-0" asChild>
                          <Link href="/profile">Votre compte : voir le profil</Link>
                        </Button>
                      ) : (
                        canManageUsers && (
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" asChild>
                              <Link href={`/users/manage?id=${u.id}`}>
                                <Edit aria-hidden="true" />
                                Modifier<span className="sr-only"> {u.fullName}</span>
                              </Link>
                            </Button>
                            {deleteDialog(
                              u,
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeletingUser(u)}
                              >
                                <Trash2 aria-hidden="true" />
                                Supprimer<span className="sr-only"> {u.fullName}</span>
                              </Button>
                            )}
                          </div>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
              <Table
                fitScreen
                containerClassName={cn(
                  'table-fit-screen hidden rounded-md border md:block',
                  pageLoading && 'opacity-60 transition-opacity'
                )}
                scrollLabel="Liste des utilisateurs"
              >
                <TableHeader className="sticky top-0 z-10 bg-card border-b">
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Rôle</TableHead>
                    <TableHead>Direction / Division</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageUsers.map(u => {
                    const isSelf = user && u.id === user.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">
                          <div className="flex flex-col">
                            <span>{u.fullName}</span>
                            <AccountStatusBadge status={u.accountStatus} />
                          </div>
                        </TableCell>
                        <TableCell>
                          <RoleBadge>{getRoleLabel(u.role)}</RoleBadge>
                        </TableCell>
                        <TableCell>
                          {u.directionAbbreviation}
                          {u.divisionAbbreviation && (
                            <span className="text-muted-foreground">
                              {' '}
                              {'>'} {u.divisionAbbreviation}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="break-all">{u.email}</TableCell>
                        {!isSelf && canManageUsers && (
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Button variant="ghost" size="icon" asChild>
                                <Link href={`/users/manage?id=${u.id}`} title="Modifier">
                                  <Edit className="h-4 w-4" aria-hidden="true" />
                                  <span className="sr-only">Modifier {u.fullName}</span>
                                </Link>
                              </Button>
                              {deleteDialog(
                                u,
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => setDeletingUser(u)}
                                  title="Supprimer"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  <span className="sr-only">Supprimer {u.fullName}</span>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                        {(isSelf || !canManageUsers) && (
                          <TableCell className="text-right">
                            {/* Your own account is changed from the profile page, never deleted from here: say so
                                rather than show two greyed-out buttons with no reason */}
                            {isSelf && (
                              <Button variant="link" size="sm" className="h-auto px-0" asChild>
                                <Link href="/profile">Votre compte : voir le profil</Link>
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={pageSize}
                total={total ?? 0}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                loading={pageLoading}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const AuthedUsersPage = withAuth(UsersPage, ALL_USER_ROLES);

// useSearchParams (the page and size live in the URL) needs a Suspense boundary
export default function UsersRoute() {
  return (
    <Suspense fallback={<UsersPageSkeleton />}>
      <AuthedUsersPage />
    </Suspense>
  );
}
