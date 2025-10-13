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
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useHasHydrated } from '@/hooks/use-has-hydrated';

const userRoles: UserRole[] = ["Admin", "ST", "SM", "CE", "SB", "SOR", "TP"];

// Loading skeleton component that follows UI/UX best practices
function UserManagementSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* Form fields skeleton */}
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full rounded-md" />
              </div>
            ))}
            
            {/* Project accesses skeleton */}
            <div className="space-y-4 pt-4">
              <Skeleton className="h-5 w-32" />
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-3 border rounded-lg">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-8 w-24 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
            
            {/* Buttons skeleton */}
            <div className="flex justify-end gap-2 pt-4">
              <Skeleton className="h-10 w-24 rounded-md" />
              <Skeleton className="h-10 w-24 rounded-md" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function UserManagementPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const { allUsers: users, addUser, updateUser, fetchUsers } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const hasHydrated = useHasHydrated();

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
  const [directionId, setDirectionId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [selectedDirectionIds, setSelectedDirectionIds] = useState<string[]>([]);
  const [projectAccesses, setProjectAccesses] = useState<{ directionId: string, divisionId?: string }[]>([]);

  const [availableDivisions, setAvailableDivisions] = useState(divisions);
  const [isLoading, setIsLoading] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(true);

  // Show loading skeleton while data is being fetched
  if (!hasHydrated || isDataLoading) {
    return <UserManagementSkeleton />;
  }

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
    if (isEditMode && userId && users.length > 0) { // Changed allUsers to users
      const userToEdit = users.find(u => u.id === userId); // Changed allUsers to users
      if (userToEdit) {
        console.log('Loading user data for edit:', userToEdit); // Debug log
        setFullName(userToEdit.fullName || '');
        setEmail(userToEdit.email || '');
        setRole(userToEdit.role || 'ST');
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
          const accesses: { directionId: string, divisionId?: string }[] = userToEdit.projectAccesses.map(pa => ({
            directionId: pa.directionId,
            divisionId: pa.divisionId === null ? undefined : pa.divisionId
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
  }, [isEditMode, userId, users, divisions]); // Changed allUsers to users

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
          let newAccesses = prev.filter(pa => !(pa.directionId === directionId && pa.divisionId === undefined));
          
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
          let newAccesses = prev.filter(pa => !(pa.directionId === directionId && pa.divisionId === undefined));

          // Check if this direction+division combination already exists
          const existingIndex = newAccesses.findIndex(pa =>
            pa.directionId === directionId && pa.divisionId === divisionId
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
          const allDivisionsSelected = directionDivisions.length > 0 &&
            directionDivisions.every(division =>
              selectedDivisionIds.includes(division.id)
            );
          
          // If all divisions are selected, replace individual selections with "all divisions"
          if (allDivisionsSelected) {
            // Remove individual division selections for this direction
            const filteredAccesses = finalAccesses.filter(pa =>
              !(pa.directionId === directionId && pa.divisionId !== undefined)
            );
            // Add "all divisions" access
            filteredAccesses.push({ directionId, divisionId: undefined });
            return filteredAccesses;
          }
          
          return finalAccesses;
        }
      }
    });
  };

  const handleDivisionSelect = (divisionId: string, selected: boolean) => {
    if (selected) {
      setProjectAccesses(prev => [...prev, { directionId, divisionId }]);
    } else {
      setProjectAccesses(prev => prev.filter(pa => !(pa.directionId === directionId && pa.divisionId === divisionId)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    // Validation
    if (!fullName || !email || (!isEditMode && (!password || password !== confirmPassword))) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Veuillez remplir tous les champs obligatoires.',
      });
      setIsLoading(false);
      return;
    }

    if (!isEditMode && password !== confirmPassword) {
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: 'Les mots de passe ne correspondent pas.',
      });
      setIsLoading(false);
      return;
    }

    try {
      const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>> = {
        fullName,
        email,
        role,
        directionId: role === 'Admin' ? undefined : directionId || undefined,
        divisionId: role === 'Admin' ? undefined : divisionId || undefined,
        projectAccesses: projectAccesses.length > 0 ? projectAccesses : undefined,
      };

      if (!isEditMode) {
        // Add password for new users
        if (password) {
          (userData as any).password = password;
        }
        await addUser(userData);
        showSuccess('Succès', "L'utilisateur a été créé.");
      } else {
        // For edit mode, only update if password is provided
        if (password) {
          (userData as any).password = password;
        }
        await updateUser(userId, userData);
        showSuccess('Succès', "L'utilisateur a été mis à jour.");
      }

      router.push('/dashboard/admin/users');
    } catch (error) {
      console.error('Error saving user:', error);
      const errorDetails = handleApiError(error, isEditMode ? 'mise à jour utilisateur' : 'création utilisateur');
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const operationalDirections = directions.filter(d => d.id !== 'dir-admin');

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
              <span className="sr-only">Retour</span>
            </Button>
            <div>
              <CardTitle>{isEditMode ? 'Modifier un utilisateur' : 'Créer un utilisateur'}</CardTitle>
              <CardDescription>
                {isEditMode 
                  ? 'Modifiez les informations de l\'utilisateur ci-dessous.' 
                  : 'Remplissez les informations pour créer un nouvel utilisateur.'}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="fullName">Nom complet *</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {!isEditMode && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe *</Label>
                    <div className="relative">
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-1/2 transform -translate-y-1/2"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirmer le mot de passe *</Label>
                    <div className="relative">
                      <Input
                        id="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-1/2 transform -translate-y-1/2"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      >
                        {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>
                </>
              )}
              {isEditMode && (
                <div className="space-y-2">
                  <Label htmlFor="password">Nouveau mot de passe (laisser vide pour ne pas changer)</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-2 top-1/2 transform -translate-y-1/2"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="role">Rôle *</Label>
                <Select value={role} onValueChange={(value: UserRole) => setRole(value)}>
                  <SelectTrigger id="role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {userRoles.map(role => (
                      <SelectItem key={role} value={role}>{role}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {role !== 'Admin' && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="direction">Direction *</Label>
                    <Select value={directionId} onValueChange={handleDirectionChange}>
                      <SelectTrigger id="direction">
                        <SelectValue placeholder="Sélectionner une direction" />
                      </SelectTrigger>
                      <SelectContent>
                        {operationalDirections.map(dir => (
                          <SelectItem key={dir.id} value={dir.id}>{dir.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="division">Division</Label>
                    <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId}>
                      <SelectTrigger id="division">
                        <SelectValue placeholder="Sélectionner une division" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableDivisions.map(div => (
                          <SelectItem key={div.id} value={div.id}>{div.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>

            {role !== 'Admin' && (
              <div className="space-y-4 pt-4">
                <Label>Accès aux projets</Label>
                <div className="space-y-3">
                  {operationalDirections.map(dir => {
                    const isSelected = selectedDirectionIds.includes(dir.id);
                    const directionDivisions = divisions.filter(d => d.directionId === dir.id);
                    const hasAllDivisionsAccess = projectAccesses.some(pa => pa.directionId === dir.id && pa.divisionId === undefined);
                    
                    // Get selected divisions for this direction
                    const selectedDivisionIds = projectAccesses
                      .filter(pa => pa.directionId === dir.id && pa.divisionId !== undefined)
                      .map(pa => pa.divisionId as string);
                    
                    return (
                      <div key={dir.id} className="flex flex-col gap-2 p-3 border rounded-lg">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{dir.name}</span>
                          <Button
                            type="button"
                            variant={isSelected ? "default" : "outline"}
                            size="sm"
                            onClick={() => handleDirectionSelect(dir.id, !isSelected)}
                          >
                            {isSelected ? 'Sélectionné' : 'Sélectionner'}
                          </Button>
                        </div>
                        {isSelected && directionDivisions.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            <Button
                              type="button"
                              variant={hasAllDivisionsAccess ? "default" : "outline"}
                              size="sm"
                              onClick={() => handleDivisionSelectByDirection(dir.id, undefined)}
                            >
                              Toutes les divisions
                            </Button>
                            {directionDivisions.map(division => {
                              const isDivisionSelected = selectedDivisionIds.includes(division.id);
                              return (
                                <Button
                                  key={division.id}
                                  type="button"
                                  variant={isDivisionSelected ? "default" : "outline"}
                                  size="sm"
                                  onClick={() => handleDivisionSelectByDirection(dir.id, division.id)}
                                >
                                  {division.name}
                                </Button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
                disabled={isLoading}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isEditMode ? 'Mettre à jour' : 'Créer'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(UserManagementPage, ['Admin']);