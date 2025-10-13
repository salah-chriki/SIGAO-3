'use client';

import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { Edit, Mail, MapPin, User as UserIcon } from 'lucide-react';
import { GeneralSkeleton } from '@/components/ui/loading-skeletons/general-skeleton';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { Skeleton } from '@/components/ui/skeleton';

// Loading skeleton component that follows UI/UX best practices
function ProfilePageSkeleton() {
  return (
    <div className="container py-8 flex items-center justify-center min-h-[calc(100vh-200px)]">
      <div className="flex flex-col md:flex-row gap-6 w-full max-w-7xl">
        {/* Profile Card Skeleton */}
        <Card className="md:w-1/3 flex-shrink-0">
          <CardHeader className="flex flex-col items-center">
            <Skeleton className="h-24 w-24 rounded-full mb-4" />
            <div className="space-y-2 w-full">
              <Skeleton className="h-6 w-32 mx-auto" />
              <Skeleton className="h-4 w-24 mx-auto" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 rounded-full" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-4 w-4 rounded-full" />
                <Skeleton className="h-4 w-20" />
              </div>
              <Separator className="my-2" />
              <div className="flex justify-center">
                <Skeleton className="h-10 w-full rounded-md" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Details Card Skeleton */}
        <Card className="md:w-2/3">
          <CardHeader>
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <Skeleton className="h-5 w-32" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-48" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-6 w-16 rounded-full" />
                </div>
              </div>

              <div className="space-y-4">
                <Skeleton className="h-5 w-48" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-32" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-28" />
                </div>
              </div>

              <div className="space-y-4 md:col-span-2">
                <Skeleton className="h-5 w-32" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <Card className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                  </Card>
                  <Card className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                      <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                  </Card>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const router = useRouter();
  const hasHydrated = useHasHydrated();

  // Create maps for direction and division abbreviations
  const directionMap = useMemo(() => new Map((directions || []).map(d => [d.id, d])), [directions]);
  const divisionMap = useMemo(() => new Map((divisions || []).map(d => [d.id, d])), [divisions]);

  if (!hasHydrated) {
    return (
      <div className="container py-8 flex items-center justify-center min-h-[calc(100vh-200px)]">
        <ProfilePageSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container py-8 flex items-center justify-center min-h-[calc(100vh-200px)]">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <UserIcon className="h-12 w-12 text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">Utilisateur non trouvé</h2>
            <p className="text-muted-foreground mb-4">Veuillez vous connecter pour accéder à votre profil.</p>
            <Button onClick={() => router.push('/login')}>Se connecter</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const direction = user.directionId ? directionMap.get(user.directionId) : null;
  const division = user.divisionId ? divisionMap.get(user.divisionId) : null;

  return (
    <div className="container py-8 flex items-center justify-center min-h-[calc(100vh-200px)]">
      <div className="flex flex-col md:flex-row gap-6 w-full max-w-7xl">
        {/* Profile Card */}
        <Card className="md:w-1/3 flex-shrink-0">
          <CardHeader className="flex flex-col items-center">
            <Avatar className="h-24 w-24 mb-4">
              <AvatarImage src={`https://placehold.co/96x96.png?text=${user.fullName.charAt(0)}`} />
              <AvatarFallback className="text-2xl">{user.fullName.charAt(0)}</AvatarFallback>
            </Avatar>
            <CardTitle className="text-xl">{user.fullName}</CardTitle>
            <CardDescription className="flex items-center gap-2">
              <Badge variant="secondary">{user.role}</Badge>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Mail className="h-4 w-4" />
                <span>{user.email}</span>
              </div>

              {direction && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4" />
                  <span>{direction.name} ({direction.abbreviation})</span>
                </div>
              )}

              {division && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4" />
                  <span>{division.name} ({division.abbreviation})</span>
                </div>
              )}

              <Separator className="my-2" />

              <div className="flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => router.push('/change-password?from=profile')}
                  className="w-full"
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Changer le mot de passe
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Details Card */}
        <Card className="md:w-2/3">
          <CardHeader>
            <CardTitle>Informations du profil</CardTitle>
            <CardDescription>Détails de votre compte utilisateur</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="font-medium">Informations personnelles</h3>
                <div className="space-y-1 text-sm">
                  <p className="text-muted-foreground">Nom complet</p>
                  <p>{user.fullName}</p>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="text-muted-foreground">Email</p>
                  <p>{user.email}</p>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="text-muted-foreground">Statut</p>
                  <Badge variant={user.isActive ? "default" : "destructive"}>
                    {user.isActive ? "Actif" : "Inactif"}
                  </Badge>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-medium">Informations organisationnelles</h3>
                <div className="space-y-1 text-sm">
                  <p className="text-muted-foreground">Rôle</p>
                  <Badge variant="secondary">{user.role}</Badge>
                </div>

                {direction && (
                  <div className="space-y-1 text-sm">
                    <p className="text-muted-foreground">Direction</p>
                    <p>{direction.name} ({direction.abbreviation})</p>
                  </div>
                )}

                {division && (
                  <div className="space-y-1 text-sm">
                    <p className="text-muted-foreground">Division</p>
                    <p>{division.name} ({division.abbreviation})</p>
                  </div>
                )}
              </div>

              <div className="space-y-2 md:col-span-2">
                <h3 className="font-medium">Accès aux projets</h3>
                {user.projectAccesses && user.projectAccesses.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {user.projectAccesses.map((access) => {
                      const accessDirection = access.directionId ? directionMap.get(access.directionId) : null;
                      const accessDivision = access.divisionId ? divisionMap.get(access.divisionId) : null;

                      return (
                        <Card key={access.id} className="p-3">
                          <div className="flex items-center justify-between">
                            <div>
                              {accessDirection && (
                                <p className="font-medium">{accessDirection.name} ({accessDirection.abbreviation})</p>
                              )}
                              {accessDivision && (
                                <p className="text-sm text-muted-foreground">{accessDivision.name} ({accessDivision.abbreviation})</p>
                              )}
                            </div>
                            <Badge variant="outline">Accès</Badge>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Aucun accès spécifique aux projets</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}