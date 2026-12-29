'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import type { User, UserRole } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { withAuth } from '@/hooks/withAuth';
import { FormCardSkeleton, LoadingRegion } from '@/components/ui/loading-skeletons';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { FormField, FormFieldset } from '@/components/ui/form-field';
import { PasswordInput, NEW_PASSWORD_HINT, newPasswordErrors } from '@/components/ui/password-input';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { EmptyState } from '@/components/ui/empty-state';
import { checkboxBase } from '@/components/ui/field-styles';
import { categorizeError } from '@/lib/error-handling';
import { UserCog, UserPlus, UserX } from 'lucide-react';
import {
  ALL_USER_ROLES,
  buildPermissionPayload,
  getPermissionGrantsForRole,
  hasUserPermission,
} from '@/lib/user-permissions';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { logger } from '@/lib/logger';
import { PAGE_STACK } from '@/lib/page-frames';

const userRoles: UserRole[] = ['FunctionalAdmin', 'Consultant', 'ST', 'SM', 'CE', 'SB', 'SOR', 'TP'];
/** Radix Select can't hold an empty value: "no division" is this one. */
const NO_DIVISION = '__none__';
// Same rule as the API's [EmailAddress], a little stricter (a dot in the domain)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function UserManagementPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { showSuccess } = useErrorHandler();
  const { user, allUsers: users, addUser, updateUser } = useAuthStore();
  const canManageUsers = hasUserPermission(user, 'ManageUsers');
  const canAssignFunctionalAdmin = user?.role === 'Admin';
  const isReadOnly = !canManageUsers;

  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  // Get user ID from URL parameters for edit mode
  const userId = searchParams.get('id');
  const isEditMode = !!userId;

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('ST');
  const [permissionGrants, setPermissionGrants] = useState(() => getPermissionGrantsForRole('ST'));
  const [directionId, setDirectionId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [selectedDirectionIds, setSelectedDirectionIds] = useState<string[]>([]);
  const [projectAccesses, setProjectAccesses] = useState<{ directionId: string; divisionId?: string }[]>([]);
  // The edited user's status, sent back unchanged (the form used to send isActive: true and so re-activated a
  // deactivated account on every edit)
  const [isActive, setIsActive] = useState(true);
  const [editedRole, setEditedRole] = useState<UserRole | null>(null);
  const [userNotFound, setUserNotFound] = useState(false);

  const [availableDivisions, setAvailableDivisions] = useState(divisions);
  const [isLoading, setIsLoading] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [showErrors, setShowErrors] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const isFunctionalAdminRole = role === 'FunctionalAdmin';
  const assignableRoles: UserRole[] = canAssignFunctionalAdmin
    ? userRoles
    : userRoles.filter(r => r !== 'FunctionalAdmin');
  // The edited user's own role is always listed (an Admin, or a FunctionalAdmin seen by a non-Admin), or the
  // field showed blank
  const roleOptions: UserRole[] =
    editedRole && !assignableRoles.includes(editedRole) ? [editedRole, ...assignableRoles] : assignableRoles;
  const normalizedPermissionGrants = isFunctionalAdminRole
    ? { ...permissionGrants, ManageUsers: true, AccessAOHistory: false }
    : permissionGrants;

  // Ensure stores are loaded when component mounts
  useEffect(() => {
    const loadStoreData = async () => {
      try {
        setIsDataLoading(true);
        // Always try to fetch data - the stores will handle hydration internally
        await useAuthStore.getState().fetchUsers();
        await useDirectionStore.getState().fetchDirections();
        await useDivisionStore.getState().fetchDivisions();
      } catch (error) {
        logger.error('Error loading store data:', error);
      } finally {
        setIsDataLoading(false);
      }
    };

    loadStoreData();
  }, []);

  useEffect(() => {
    if (user && !canManageUsers) router.replace('/unauthorized');
  }, [user, canManageUsers, router]);

  // Fill the form from the edited user once the lists have loaded — once only: a later refresh of the user list
  // (fetchUsers after any write) used to overwrite what the admin was typing
  const [filledFor, setFilledFor] = useState<string | null>(null);
  if (isEditMode && userId && !isDataLoading && filledFor !== userId) {
    const userToEdit = users.find(u => u.id === userId);
    if (!userToEdit) {
      if (!userNotFound) setUserNotFound(true);
    } else {
      setFilledFor(userId);
      setUserNotFound(false);
      setFullName(userToEdit.fullName || '');
      setEmail(userToEdit.email || '');
      setRole(userToEdit.role || 'ST');
      setEditedRole(userToEdit.role || null);
      setIsActive(userToEdit.isActive !== false);
      setPermissionGrants(getPermissionGrantsForRole(userToEdit.role || 'ST', userToEdit));
      const userDirection = userToEdit.directionId || '';
      setDirectionId(userDirection);
      setAvailableDivisions(divisions.filter(d => d.directionId === userDirection));
      setDivisionId(userToEdit.divisionId || '');

      if (userToEdit.projectAccesses && userToEdit.projectAccesses.length > 0) {
        // null divisionId (all divisions) becomes undefined, as in the rest of the form
        const accesses: { directionId: string; divisionId?: string }[] = userToEdit.projectAccesses.map(pa => ({
          directionId: pa.directionId,
          divisionId: pa.divisionId === null ? undefined : pa.divisionId,
        }));
        setProjectAccesses(accesses);
        setSelectedDirectionIds(Array.from(new Set(accesses.map(a => a.directionId))));
      }
    }
  }

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setPermissionGrants(getPermissionGrantsForRole(newRole));
  };

  // A new account gets access to its own direction's projects by default (the admin can untick it): otherwise an
  // ST created without it can't create a DAO for their own direction, and it's easy to forget. Only the access
  // added this way follows a change of direction; anything the admin ticked is left as it is.
  const autoAccessDirection = useRef<string | null>(null);
  const handleDirectionChange = (newDirectionId: string) => {
    setDirectionId(newDirectionId);
    setDivisionId('');
    setAvailableDivisions(divisions.filter(d => d.directionId === newDirectionId));
    if (isEditMode || !newDirectionId) return;
    const onlyAuto =
      projectAccesses.length === 0 ||
      (projectAccesses.length === 1 &&
        projectAccesses[0].directionId === autoAccessDirection.current &&
        projectAccesses[0].divisionId === undefined);
    if (!onlyAuto) return;
    autoAccessDirection.current = newDirectionId;
    setSelectedDirectionIds([newDirectionId]);
    setProjectAccesses([{ directionId: newDirectionId, divisionId: undefined }]);
  };

  const handleDirectionSelect = (directionId: string, selected: boolean) => {
    if (selected) {
      setSelectedDirectionIds(prev => [...prev, directionId]);
      // Add a new project access entry with undefined divisionId (meaning all divisions)
      setProjectAccesses(prev => [...prev, { directionId, divisionId: undefined }]);
    } else {
      setSelectedDirectionIds(prev => prev.filter(id => id !== directionId));
      // Remove the project access entry
      setProjectAccesses(prev => prev.filter(pa => pa.directionId !== directionId));
    }
  };

  const handleDivisionSelectByDirection = (directionId: string, divisionId: string | undefined) => {
    setProjectAccesses(prev => {
      if (divisionId === undefined) {
        // "All divisions" selected - remove any existing entries for this direction and add one without division
        const newAccesses = prev.filter(pa => pa.directionId !== directionId);
        newAccesses.push({ directionId, divisionId: undefined });
        return newAccesses;
      } else {
        // Specific division clicked
        const hasAllDivisionsAccess = prev.some(pa => pa.directionId === directionId && pa.divisionId === undefined);

        if (hasAllDivisionsAccess) {
          // If "all divisions" is currently selected, clicking a specific division should:
          // 1. Remove the "all divisions" access
          // 2. Add individual access for all OTHER divisions (not the clicked one)
          const newAccesses = prev.filter(pa => !(pa.directionId === directionId && pa.divisionId === undefined));

          // Get all divisions for this direction
          const directionDivisions = divisions.filter(d => d.directionId === directionId);

          // Add access for all divisions except the clicked one
          directionDivisions.forEach(division => {
            if (division.id !== divisionId) {
              newAccesses.push({ directionId, divisionId: division.id });
            }
          });

          return newAccesses;
        } else {
          // Normal toggle behavior when "all divisions" is not selected
          // First, remove any "all divisions" access for this direction (just in case)
          const newAccesses = prev.filter(pa => !(pa.directionId === directionId && pa.divisionId === undefined));

          // Check if this direction+division combination already exists
          const existingIndex = newAccesses.findIndex(
            pa => pa.directionId === directionId && pa.divisionId === divisionId
          );

          // Get all divisions for this direction
          const directionDivisions = divisions.filter(d => d.directionId === directionId);

          // Get currently selected divisions for this direction (before making changes)
          const currentlySelectedDivisionIds = newAccesses
            .filter(pa => pa.directionId === directionId && pa.divisionId !== undefined)
            .map(pa => pa.divisionId);

          let finalAccesses;
          if (existingIndex !== -1) {
            // Trying to remove a division - check if it's the last one
            if (currentlySelectedDivisionIds.length === 1 && currentlySelectedDivisionIds[0] === divisionId) {
              // This is the last division - don't remove it
              finalAccesses = newAccesses;
            } else {
              // Remove the existing entry (toggle off)
              finalAccesses = newAccesses.filter((_, index) => index !== existingIndex);
            }
          } else {
            // Add new entry for this direction+division combination
            finalAccesses = [...newAccesses, { directionId, divisionId }];
          }

          // Check if all divisions for this direction are now selected
          // Get currently selected divisions for this direction (after making changes)
          const selectedDivisionIds = finalAccesses
            .filter(pa => pa.directionId === directionId && pa.divisionId !== undefined)
            .map(pa => pa.divisionId);

          // Check if all divisions are selected
          const allDivisionsSelected =
            directionDivisions.length > 0 &&
            directionDivisions.every(division => selectedDivisionIds.includes(division.id));

          // If all divisions are selected, replace individual selections with "all divisions"
          if (allDivisionsSelected) {
            // Remove individual division selections for this direction
            const filteredAccesses = finalAccesses.filter(
              pa => !(pa.directionId === directionId && pa.divisionId !== undefined)
            );
            // Add "all divisions" selection
            filteredAccesses.push({ directionId, divisionId: undefined });
            return filteredAccesses;
          }

          return finalAccesses;
        }
      }
    });
  };

  const isDirectionalRole = role !== 'Admin';

  // Every field error, keyed by field id, in screen order (the summary reads top to bottom)
  const formErrors: Record<string, string> = {};
  const trimmedName = fullName.trim();
  const trimmedEmail = email.trim();
  if (!trimmedName) formErrors.fullName = 'Saisissez le nom complet.';
  else if (trimmedName.length < 2) formErrors.fullName = 'Le nom complet doit contenir au moins 2 caractères.';
  if (!trimmedEmail) formErrors.email = 'Saisissez l’adresse email.';
  else if (!EMAIL_PATTERN.test(trimmedEmail))
    formErrors.email = 'Saisissez une adresse email valide, par exemple prenom.nom@onssa.gov.ma.';
  if (!isEditMode) {
    const pw = newPasswordErrors(password, confirmPassword);
    if (pw.password) formErrors.password = pw.password;
    if (pw.confirmation) formErrors.confirmPassword = pw.confirmation;
  }
  if (!canAssignFunctionalAdmin && role === 'FunctionalAdmin' && editedRole !== 'FunctionalAdmin')
    formErrors.role = 'Vous n’avez pas le droit d’attribuer le rôle Administrateur fonctionnel.';
  if (isDirectionalRole && !directionId) formErrors.direction = 'Choisissez la direction de l’utilisateur.';
  const visibleErrors = showErrors ? formErrors : {};

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return; // a second Enter while saving
    if (Object.keys(formErrors).length > 0) {
      setShowErrors(true);
      focusErrorSummary(errorSummaryRef);
      return;
    }
    setIsLoading(true);

    // What the API stores: trimmed name, e-mail in lower case (sign-in compares it as typed)
    const common = {
      fullName: trimmedName,
      email: trimmedEmail.toLowerCase(),
      role,
      directionId: isDirectionalRole ? directionId : undefined,
      divisionId: isDirectionalRole && divisionId ? divisionId : undefined,
      projectAccesses,
      ...buildPermissionPayload(role, normalizedPermissionGrants),
    };

    try {
      if (isEditMode && userId) {
        const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt' | 'password'>> = { ...common, isActive };
        await updateUser(userId, userData);
        showSuccess('Utilisateur mis à jour', `${trimmedName} a été mis à jour.`);
      } else {
        const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>> = {
          ...common,
          password,
          isActive: true,
        };
        await addUser(userData);
        showSuccess('Utilisateur créé', `${trimmedName} peut se connecter avec ${common.email}.`);
      }
      router.push('/users');
    } catch (error) {
      // One message, with the API's reason (e-mail already used…); everything typed stays in the form
      logger.error('User management error:', error);
      toast({
        variant: 'destructive',
        title: isEditMode ? 'Mise à jour impossible' : 'Création impossible',
        description: categorizeError(error).userMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // The same header loading or not, so the form card lands where its placeholder was
  const header = (
    <PageHeader
      back={{ href: '/users', label: 'Retour aux utilisateurs' }}
      breadcrumbs={[
        { label: 'Utilisateurs', href: '/users' },
        { label: isEditMode ? 'Modifier' : 'Nouvel utilisateur', icon: isEditMode ? UserCog : UserPlus },
      ]}
      title={isEditMode ? 'Modifier un utilisateur' : 'Créer un utilisateur'}
      description={
        isEditMode
          ? 'Modifiez les informations de l’utilisateur ci-dessous.'
          : 'Remplissez les informations ci-dessous pour créer un utilisateur. Les champs marqués d’un * sont obligatoires.'
      }
    />
  );

  if (isDataLoading) {
    return (
      <div className={PAGE_STACK}>
        {header}
        <LoadingRegion label="Chargement du formulaire utilisateur">
          <FormCardSkeleton fields={8} />
        </LoadingRegion>
      </div>
    );
  }

  if (userNotFound) {
    return (
      <div className={PAGE_STACK}>
        {header}
        <EmptyState
          icon={UserX}
          title="Utilisateur introuvable"
          description="Ce compte n’existe plus ou le lien est incorrect."
          action={<Button onClick={() => router.push('/users')}>Retour aux utilisateurs</Button>}
        />
      </div>
    );
  }

  return (
    <div className={PAGE_STACK}>
      {header}

      <form onSubmit={handleSave} noValidate aria-busy={isLoading}>
        <ErrorSummary ref={errorSummaryRef} errors={visibleErrors} className="mb-6" />
        <Card>
          <CardHeader>
            <CardTitle>Informations de l’utilisateur</CardTitle>
            <CardDescription>
              {isEditMode
                ? 'Modifiez les informations de l’utilisateur.'
                : 'Saisissez les informations du nouvel utilisateur.'}
            </CardDescription>
          </CardHeader>
          {/* disabled while saving: what is sent is what is on screen */}
          <fieldset disabled={isReadOnly || isLoading} className="min-w-0">
            {/* first inside the fieldset, but under the CardHeader: no top padding of its own */}
            <CardContent className="space-y-6 first:pt-0 sm:first:pt-0">
              <div className="grid gap-4 md:grid-cols-2">
                <FormField id="fullName" label="Nom complet" required error={visibleErrors.fullName}>
                  <Input
                    name="fullName"
                    autoComplete="off"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    maxLength={200}
                  />
                </FormField>

                <FormField id="email" label="Email" required error={visibleErrors.email}>
                  {/* off: the browser would offer the administrator's own sign-in e-mail */}
                  <Input
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    spellCheck={false}
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    maxLength={255}
                  />
                </FormField>
              </div>

              {!isEditMode && (
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    id="password"
                    label="Mot de passe"
                    hint={`${NEW_PASSWORD_HINT} L’utilisateur pourra le changer.`}
                    required
                    error={visibleErrors.password}
                  >
                    <PasswordInput
                      name="new-password"
                      autoComplete="new-password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                    />
                  </FormField>

                  <FormField
                    id="confirmPassword"
                    label="Confirmer le mot de passe"
                    required
                    error={visibleErrors.confirmPassword}
                  >
                    <PasswordInput
                      name="confirm-password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                    />
                  </FormField>
                </div>
              )}

              <FormField id="role" label="Rôle" required error={visibleErrors.role}>
                {control => (
                  <Select value={role} onValueChange={v => handleRoleChange(v as UserRole)} disabled={isReadOnly}>
                    <SelectTrigger {...control}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roleOptions.map(r => (
                        <SelectItem key={r} value={r} disabled={!assignableRoles.includes(r)}>
                          {/* « ST » alone means nothing to a new administrator: the service's name with it */}
                          {getRoleFullName(r) === getRoleLabel(r)
                            ? getRoleLabel(r)
                            : `${getRoleLabel(r)} – ${getRoleFullName(r)}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </FormField>

              {isDirectionalRole && (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField id="direction" label="Direction" required error={visibleErrors.direction}>
                      {control => (
                        <Select value={directionId} onValueChange={handleDirectionChange} disabled={isReadOnly}>
                          <SelectTrigger {...control}>
                            <SelectValue placeholder="Sélectionner une direction…" />
                          </SelectTrigger>
                          <SelectContent>
                            {directions
                              .filter(d => d.id !== 'dir-admin')
                              .map(d => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.abbreviation} – {d.name}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      )}
                    </FormField>

                    <FormField
                      id="division"
                      label="Division"
                      hint={directionId ? 'Facultative.' : 'Choisissez d’abord la direction.'}
                    >
                      {control => (
                        <Select
                          value={divisionId || NO_DIVISION}
                          onValueChange={v => setDivisionId(v === NO_DIVISION ? '' : v)}
                          disabled={!directionId || isReadOnly}
                        >
                          <SelectTrigger {...control}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {/* a division chosen by mistake can be taken off again */}
                            <SelectItem value={NO_DIVISION}>Aucune division</SelectItem>
                            {availableDivisions.map(d => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.abbreviation} – {d.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </FormField>
                  </div>

                  {/* User Access Management Section */}
                  <FormFieldset
                    legend="Accès aux projets"
                    hint="Les directions (et, si besoin, les divisions) dont l’utilisateur voit les projets."
                    className="space-y-3 rounded-md border p-4"
                  >
                    <div className="max-h-80 space-y-2 overflow-y-auto rounded-md border bg-muted-subtle p-2">
                      {directions.map(direction => {
                        const isDirectionSelected = selectedDirectionIds.includes(direction.id);
                        const directionDivisions = divisions.filter(d => d.directionId === direction.id);
                        const directionAccesses = projectAccesses.filter(pa => pa.directionId === direction.id);
                        // "all divisions" is an access without divisionId
                        const hasAllDivisionsAccess = directionAccesses.some(pa => !pa.divisionId);
                        const selectedDivisionIds = directionAccesses
                          .filter(pa => pa.divisionId !== undefined)
                          .map(pa => pa.divisionId);

                        return (
                          <div key={direction.id} className="rounded-md border bg-card">
                            <label
                              htmlFor={`direction-${direction.id}`}
                              className="flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm font-medium"
                            >
                              <input
                                type="checkbox"
                                id={`direction-${direction.id}`}
                                checked={isDirectionSelected}
                                onChange={e => handleDirectionSelect(direction.id, e.target.checked)}
                                className={checkboxBase}
                              />
                              {direction.abbreviation} – {direction.name}
                            </label>

                            {isDirectionSelected && directionDivisions.length > 0 && (
                              <fieldset className="min-w-0 pb-3 pl-10 pr-3">
                                <legend className="mb-1 text-xs text-muted-foreground">
                                  Divisions de {direction.abbreviation} (facultatif)
                                </legend>
                                <label
                                  htmlFor={`division-all-${direction.id}`}
                                  className="flex min-h-8 cursor-pointer items-center gap-3 text-sm"
                                >
                                  <input
                                    type="checkbox"
                                    id={`division-all-${direction.id}`}
                                    checked={hasAllDivisionsAccess}
                                    onChange={() => handleDivisionSelectByDirection(direction.id, undefined)}
                                    className={checkboxBase}
                                  />
                                  Toutes les divisions
                                </label>
                                {directionDivisions.map(division => {
                                  // checked when "all divisions" is, or this one is
                                  const isVisuallyChecked =
                                    hasAllDivisionsAccess || selectedDivisionIds.includes(division.id);
                                  return (
                                    <label
                                      key={division.id}
                                      htmlFor={`division-${division.id}`}
                                      className="ml-6 flex min-h-8 cursor-pointer items-center gap-3 text-sm"
                                    >
                                      <input
                                        type="checkbox"
                                        id={`division-${division.id}`}
                                        checked={isVisuallyChecked}
                                        onChange={() => handleDivisionSelectByDirection(direction.id, division.id)}
                                        className={checkboxBase}
                                      />
                                      {division.abbreviation} – {division.name}
                                    </label>
                                  );
                                })}
                              </fieldset>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </FormFieldset>
                </>
              )}

              {!isFunctionalAdminRole && (
                <FormFieldset legend="Permissions">
                  <div className="grid gap-3 rounded-md border p-3 md:grid-cols-2">
                    <label className="flex min-h-8 cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={permissionGrants.ManageUsers}
                        onChange={e => setPermissionGrants(prev => ({ ...prev, ManageUsers: e.target.checked }))}
                        className={checkboxBase}
                      />
                      Gérer les utilisateurs
                    </label>
                    <label className="flex min-h-8 cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={permissionGrants.AccessAOHistory}
                        onChange={e => setPermissionGrants(prev => ({ ...prev, AccessAOHistory: e.target.checked }))}
                        className={checkboxBase}
                      />
                      Accéder à l’historique des AO
                    </label>
                    <label className="flex min-h-8 cursor-pointer items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={permissionGrants.ReviewFeedback}
                        onChange={e => setPermissionGrants(prev => ({ ...prev, ReviewFeedback: e.target.checked }))}
                        className={checkboxBase}
                      />
                      Examiner les contributions à la consultation
                    </label>
                  </div>
                </FormFieldset>
              )}
            </CardContent>
          </fieldset>

          <CardFooter className="justify-end gap-4">
            <Button type="button" variant="outline" onClick={() => router.push('/users')} disabled={isLoading}>
              Annuler
            </Button>
            {canManageUsers && (
              <Button type="submit" loading={isLoading}>
                {isLoading
                  ? isEditMode
                    ? 'Mise à jour en cours…'
                    : 'Création en cours…'
                  : isEditMode
                    ? 'Mettre à jour'
                    : 'Créer l’utilisateur'}
              </Button>
            )}
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}

export default withAuth(UserManagementPage, ALL_USER_ROLES);
