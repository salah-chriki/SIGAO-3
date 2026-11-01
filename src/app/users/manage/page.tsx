'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import type { User, UserRole } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { withAuth } from '@/hooks/withAuth';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import {
  ALL_USER_ROLES,
  buildPermissionPayload,
  getPermissionGrantsForRole,
  hasUserPermission,
} from '@/lib/user-permissions';
import { getRoleLabel } from '@/lib/role-labels';

const userRoles: UserRole[] = ['FunctionalAdmin', 'Consultant', 'ST', 'SM', 'CE', 'SB', 'SOR', 'TP'];

function UserManagementPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('ST');
  const [permissionGrants, setPermissionGrants] = useState(() => getPermissionGrantsForRole('ST'));
  const [directionId, setDirectionId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [selectedDirectionIds, setSelectedDirectionIds] = useState<string[]>([]);
  const [projectAccesses, setProjectAccesses] = useState<{ directionId: string; divisionId?: string }[]>([]);

  const [availableDivisions, setAvailableDivisions] = useState(divisions);
  const [isLoading, setIsLoading] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const isFunctionalAdminRole = role === 'FunctionalAdmin';
  const assignableRoles: UserRole[] = canAssignFunctionalAdmin
    ? userRoles
    : userRoles.filter(r => r !== 'FunctionalAdmin');
  const normalizedPermissionGrants = isFunctionalAdminRole
    ? { ...permissionGrants, ManageUsers: true, AccessAOHistory: false }
    : permissionGrants;

  // Ensure stores are loaded when component mounts
  useEffect(() => {
    const loadStoreData = async () => {
      try {
        setIsDataLoading(true);
        // Always try to fetch data - the stores will handle hydration internally
        await useAuthStore.getState().fetchUsers(); // Changed from fetchAllUsers
        await useDirectionStore.getState().fetchDirections();
        await useDivisionStore.getState().fetchDivisions();
      } catch (error) {
        console.error('Error loading store data:', error);
      } finally {
        setIsDataLoading(false);
      }
    };

    loadStoreData();
  }, []);

  // Load user data for edit mode
  useEffect(() => {
    if (user && !canManageUsers) {
      router.replace('/unauthorized');
      return;
    }

    if (isEditMode && userId && users.length > 0) {
      // Changed allUsers to users
      const userToEdit = users.find(u => u.id === userId); // Changed allUsers to users
      if (userToEdit) {
        console.log('Loading user data for edit:', userToEdit); // Debug log
        setFullName(userToEdit.fullName || '');
        setEmail(userToEdit.email || '');
        setRole(userToEdit.role || 'ST');
        setPermissionGrants(getPermissionGrantsForRole(userToEdit.role || 'ST', userToEdit));
        const userDirection = userToEdit.directionId || '';
        setDirectionId(userDirection);
        if (userDirection && divisions.length > 0) {
          setAvailableDivisions(divisions.filter(d => d.directionId === userDirection));
        }
        setDivisionId(userToEdit.divisionId || '');

        // Load project accesses if they exist
        if (userToEdit.projectAccesses && userToEdit.projectAccesses.length > 0) {
          // Convert to the new format where each access is a separate entry
          // Convert null divisionId to undefined for consistency with frontend logic
          const accesses: { directionId: string; divisionId?: string }[] = userToEdit.projectAccesses.map(pa => ({
            directionId: pa.directionId,
            divisionId: pa.divisionId === null ? undefined : pa.divisionId,
          }));

          setProjectAccesses(accesses);
          // Get unique direction IDs for selectedDirectionIds
          const uniqueDirectionIds = Array.from(new Set(accesses.map(a => a.directionId)));
          setSelectedDirectionIds(uniqueDirectionIds);
        }
      } else {
        console.warn('User not found in users array:', userId); // Debug log
      }
    }
  }, [isEditMode, userId, users, divisions, user, canManageUsers, router]); // Changed allUsers to users

  const handleRoleChange = (newRole: UserRole) => {
    setRole(newRole);
    setPermissionGrants(getPermissionGrantsForRole(newRole));
  };

  const handleDirectionChange = (newDirectionId: string) => {
    setDirectionId(newDirectionId);
    setDivisionId('');
    setAvailableDivisions(divisions.filter(d => d.directionId === newDirectionId));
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

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setRole('ST');
    setPermissionGrants(getPermissionGrantsForRole('ST'));
    setDirectionId('');
    setDivisionId('');
    setAvailableDivisions([]);
    setSelectedDirectionIds([]);
    setProjectAccesses([]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // Validation
    if (!fullName || !email || !role) {
      const errorDetails = handleApiError(
        new Error("Le nom, l'email et le rôle sont obligatoires."),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      setIsLoading(false);
      return;
    }

    if (!canAssignFunctionalAdmin && role === 'FunctionalAdmin') {
      const errorDetails = handleApiError(
        new Error("Vous n'avez pas le droit d'attribuer le rôle Administrateur fonctionnel."),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      setIsLoading(false);
      return;
    }

    // For new users, validate passwords
    if (!isEditMode) {
      if (!password || !confirmPassword) {
        const errorDetails = handleApiError(
          new Error('Les mots de passe sont obligatoires.'),
          'validation de formulaire'
        );
        toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
        setIsLoading(false);
        return;
      }

      if (password !== confirmPassword) {
        const errorDetails = handleApiError(
          new Error('Les mots de passe ne correspondent pas.'),
          'validation de formulaire'
        );
        toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
        setIsLoading(false);
        return;
      }
    }

    const isDirectionalRole = role !== 'Admin';
    if (isDirectionalRole && !directionId) {
      const errorDetails = handleApiError(
        new Error('La direction est obligatoire pour ce rôle.'),
        'validation de formulaire'
      );
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
      setIsLoading(false);
      return;
    }

    try {
      if (isEditMode && userId) {
        // Update existing user
        const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt' | 'password'>> = {
          fullName,
          email,
          role,
          directionId: isDirectionalRole ? directionId : undefined,
          divisionId: isDirectionalRole && divisionId ? divisionId : undefined,
          projectAccesses,
          ...buildPermissionPayload(role, normalizedPermissionGrants),
          isActive: true,
        };

        await updateUser(userId, userData); // Use updateUser from useUserStore
        showSuccess('Succès', 'Utilisateur mis à jour avec succès.');
      } else {
        // Create new user
        const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>> = {
          fullName,
          email,
          password, // Use the provided password
          role,
          directionId: isDirectionalRole ? directionId : undefined,
          divisionId: isDirectionalRole && divisionId ? divisionId : undefined,
          projectAccesses,
          ...buildPermissionPayload(role, normalizedPermissionGrants),
          isActive: true,
        };
        await addUser(userData); // Use addUser from useUserStore
        showSuccess('Succès', 'Utilisateur créé avec succès.');
        resetForm();
      }

      router.push('/users');
    } catch (error) {
      console.error('User management error:', error);
      const errorDetails = handleApiError(error, isEditMode ? 'mise à jour utilisateur' : 'création utilisateur');
      toast({ variant: 'destructive', title: 'Erreur', description: errorDetails.userMessage });
    } finally {
      setIsLoading(false);
    }
  };

  // Show loading state while data is being fetched
  if (isDataLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.push('/users')}>
            <ArrowLeft className="h-5 w-5" />
            <span className="sr-only">Retour</span>
          </Button>
          <div className="space-y-1">
            <h1 className="text-3xl md:text-4xl font-bold font-headline">
              {isEditMode ? 'Modifier un Utilisateur' : 'Créer un Nouvel Utilisateur'}
            </h1>
            <p className="text-lg text-muted-foreground">Chargement des données...</p>
          </div>
        </div>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-center h-32">
              <div className="text-muted-foreground">Chargement...</div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.push('/users')}>
          <ArrowLeft className="h-5 w-5" />
          <span className="sr-only">Retour</span>
        </Button>
        <div className="space-y-1">
          <h1 className="text-3xl md:text-4xl font-bold font-headline">
            {isEditMode ? 'Modifier un Utilisateur' : 'Créer un Nouvel Utilisateur'}
          </h1>
          <p className="text-lg text-muted-foreground">
            {isEditMode
              ? "Modifiez les informations de l'utilisateur ci-dessous."
              : 'Remplissez les informations ci-dessous pour créer un nouvel utilisateur.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <CardTitle>Détails de l'Utilisateur</CardTitle>
            <CardDescription>
              {isEditMode
                ? "Modifiez les informations de l'utilisateur."
                : 'Saisissez les informations du nouvel utilisateur.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="fullName">Nom complet *</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  required
                  disabled={isReadOnly}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  disabled={isReadOnly}
                />
              </div>
            </div>

            {!isEditMode && (
              <>
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe *</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        className="pr-10"
                        disabled={isReadOnly}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Cacher le mot de passe' : 'Afficher le mot de passe'}
                        disabled={isReadOnly}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4 text-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-foreground" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirmer le mot de passe *</Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        required
                        className="pr-10"
                        disabled={isReadOnly}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute inset-y-0 right-0 h-full px-3 text-muted-foreground hover:bg-transparent"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Cacher le mot de passe' : 'Afficher le mot de passe'}
                        disabled={isReadOnly}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4 text-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-foreground" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="role">Rôle *</Label>
              <Select value={role} onValueChange={v => handleRoleChange(v as UserRole)} disabled={isReadOnly}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assignableRoles.map(r => (
                    <SelectItem key={r} value={r}>
                      {getRoleLabel(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {role !== 'Admin' && (
              <>
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="direction">Direction *</Label>
                    <Select value={directionId} onValueChange={handleDirectionChange} disabled={isReadOnly}>
                      <SelectTrigger>
                        <SelectValue placeholder="Sélectionner..." />
                      </SelectTrigger>
                      <SelectContent>
                        {directions
                          .filter(d => d.id !== 'dir-admin')
                          .map(d => (
                            <SelectItem key={d.id} value={d.id}>
                              {d.abbreviation}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="division">Division (Optionnel)</Label>
                    <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId || isReadOnly}>
                      <SelectTrigger>
                        <SelectValue placeholder="Sélectionner..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableDivisions.map(d => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.abbreviation}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* User Access Management Section */}
                <div className="border rounded-lg p-4 space-y-4">
                  <h3 className="text-lg font-medium">Gestion des Accès Utilisateur</h3>
                  <p className="text-sm text-muted-foreground">
                    Définissez les accès de l'utilisateur aux directions et divisions.
                  </p>

                  <div className="space-y-4">
                    <div className="space-y-3">
                      <Label>Directions et Divisions</Label>
                      <div className="space-y-2 max-h-80 overflow-y-auto p-2 border rounded-md bg-muted/50">
                        {directions.map(direction => {
                          const isDirectionSelected = selectedDirectionIds.includes(direction.id);
                          const directionDivisions = divisions.filter(d => d.directionId === direction.id);
                          const directionAccesses = projectAccesses.filter(pa => pa.directionId === direction.id);

                          // Check if "all divisions" is selected (divisionId: undefined)
                          const hasAllDivisionsAccess = directionAccesses.some(pa => !pa.divisionId);

                          // Get selected division IDs for this direction
                          const selectedDivisionIds = directionAccesses
                            .filter(pa => pa.divisionId !== undefined)
                            .map(pa => pa.divisionId);

                          return (
                            <div key={direction.id} className="border rounded-md bg-background">
                              <div className="flex items-center space-x-2 p-3">
                                <input
                                  type="checkbox"
                                  id={`direction-${direction.id}`}
                                  checked={isDirectionSelected}
                                  onChange={e => handleDirectionSelect(direction.id, e.target.checked)}
                                  className="h-4 w-4 rounded border-2 border-primary text-primary focus:ring-primary focus:ring-offset-1"
                                  disabled={isReadOnly}
                                />
                                <label
                                  htmlFor={`direction-${direction.id}`}
                                  className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                >
                                  {direction.abbreviation} - {direction.name}
                                </label>
                              </div>

                              {isDirectionSelected && directionDivisions.length > 0 && (
                                <div className="pl-8 pr-3 pb-3">
                                  <div className="text-xs text-muted-foreground mb-2">
                                    Sélectionnez les divisions (optionnel)
                                  </div>
                                  <div className="space-y-1">
                                    <div className="flex items-center space-x-2">
                                      <input
                                        type="checkbox"
                                        id={`division-all-${direction.id}`}
                                        checked={hasAllDivisionsAccess}
                                        onChange={() => handleDivisionSelectByDirection(direction.id, undefined)}
                                        className="h-3.5 w-3.5 rounded border-2 border-primary text-primary focus:ring-primary focus:ring-offset-1"
                                        disabled={isReadOnly}
                                      />
                                      <label
                                        htmlFor={`division-all-${direction.id}`}
                                        className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                      >
                                        Toutes les divisions
                                      </label>
                                    </div>

                                    {directionDivisions.map(division => {
                                      // Check if this division is selected for this direction
                                      const isDivisionSelected = selectedDivisionIds.includes(division.id);
                                      // Show as checked if "all divisions" is selected OR this specific division is selected
                                      const isVisuallyChecked = hasAllDivisionsAccess || isDivisionSelected;

                                      return (
                                        <div key={division.id} className="flex items-center space-x-2 ml-4">
                                          <input
                                            type="checkbox"
                                            id={`division-${division.id}`}
                                            checked={isVisuallyChecked}
                                            onChange={() => handleDivisionSelectByDirection(direction.id, division.id)}
                                            className="h-3.5 w-3.5 rounded border-2 border-primary text-primary focus:ring-primary focus:ring-offset-1"
                                            disabled={isReadOnly}
                                          />
                                          <label
                                            htmlFor={`division-${division.id}`}
                                            className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                                          >
                                            {division.abbreviation} - {division.name}
                                          </label>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {!isFunctionalAdminRole && (
              <div className="space-y-2">
                <Label>Permissions</Label>
                <div className="grid md:grid-cols-2 gap-3 rounded-md border p-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={permissionGrants.ManageUsers}
                      onChange={e => setPermissionGrants(prev => ({ ...prev, ManageUsers: e.target.checked }))}
                      disabled={isReadOnly}
                      className="h-4 w-4 rounded border-2 border-primary text-primary focus:ring-primary focus:ring-offset-1"
                    />
                    <span>Gérer les utilisateurs</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={permissionGrants.AccessAOHistory}
                      onChange={e => setPermissionGrants(prev => ({ ...prev, AccessAOHistory: e.target.checked }))}
                      disabled={isReadOnly}
                      className="h-4 w-4 rounded border-2 border-primary text-primary focus:ring-primary focus:ring-offset-1"
                    />
                    <span>Accéder à l&apos;historique des AO</span>
                  </label>
                </div>
              </div>
            )}
          </CardContent>

          <div className="flex justify-end gap-4 p-6">
            <Button type="button" variant="outline" onClick={() => router.push('/users')} disabled={isLoading}>
              Annuler
            </Button>
            {canManageUsers && (
              <Button type="submit" disabled={isLoading}>
                {isLoading
                  ? isEditMode
                    ? 'Mise à jour en cours...'
                    : 'Création en cours...'
                  : isEditMode
                    ? 'Mettre à jour'
                    : "Créer l'utilisateur"}
              </Button>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}

export default withAuth(UserManagementPage, ALL_USER_ROLES);
