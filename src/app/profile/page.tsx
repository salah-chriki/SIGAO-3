'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { KeyRound, Mail, MapPin } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { YesNoBadge } from '@/components/ui/status-badge';
import { PageHeader } from '@/components/ui/page-header';
import { ProfilePageSkeleton } from '@/components/ui/loading-skeletons';
import { getRoleFullName } from '@/lib/role-labels';
import { PAGE_STACK } from '@/lib/page-frames';

/** One line of the account details: a label and its value */
function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium">{children}</dd>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const directionMap = useMemo(() => new Map((directions || []).map(d => [d.id, d])), [directions]);
  const divisionMap = useMemo(() => new Map((divisions || []).map(d => [d.id, d])), [divisions]);

  // The session is being restored (a signed-out visitor is redirected by the session watcher)
  if (!user) return <ProfilePageSkeleton />;

  const direction = user.directionId ? directionMap.get(user.directionId) : undefined;
  const division = user.divisionId ? divisionMap.get(user.divisionId) : undefined;
  const roleName = getRoleFullName(user.role);
  // "all divisions" accesses first, then by direction
  const accesses = [...(user.projectAccesses ?? [])].sort((a, b) =>
    (directionMap.get(a.directionId ?? '')?.abbreviation ?? '').localeCompare(
      directionMap.get(b.directionId ?? '')?.abbreviation ?? '',
      'fr'
    )
  );

  return (
    <div className={PAGE_STACK}>
      <PageHeader
        title="Mon profil"
        description="Les informations de votre compte. Pour les faire modifier, contactez un administrateur."
        actions={
          <Button asChild variant="outline">
            <Link href="/change-password?from=profile">
              <KeyRound aria-hidden="true" />
              Changer le mot de passe
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <Card className="flex-shrink-0 md:w-1/3">
          <CardHeader className="flex flex-col items-center text-center">
            <Avatar className="mb-4 h-24 w-24">
              <AvatarFallback className="text-2xl">{user.fullName.charAt(0)}</AvatarFallback>
            </Avatar>
            <CardTitle className="break-words text-xl">{user.fullName}</CardTitle>
            <CardDescription>{roleName}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-all">{user.email}</span>
            </p>
            {user.directionAbbreviation && (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {user.directionAbbreviation}
                  {user.divisionAbbreviation ? ` > ${user.divisionAbbreviation}` : ''}
                </span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 flex-1">
          <CardHeader>
            <CardTitle>Informations du compte</CardTitle>
          </CardHeader>
          <CardContent className="space-y-8">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Detail label="Nom complet">{user.fullName}</Detail>
              <Detail label="Email">{user.email}</Detail>
              <Detail label="Rôle">
                {roleName}
                {roleName !== user.role && <span className="font-normal text-muted-foreground"> ({user.role})</span>}
              </Detail>
              <Detail label="Statut">
                <YesNoBadge value={!!user.isActive} yes="Actif" no="Inactif" />
              </Detail>
              {(direction || user.directionAbbreviation) && (
                <Detail label="Direction">
                  {direction ? `${direction.name} (${direction.abbreviation})` : user.directionAbbreviation}
                </Detail>
              )}
              {(division || user.divisionAbbreviation) && (
                <Detail label="Division">
                  {division ? `${division.name} (${division.abbreviation})` : user.divisionAbbreviation}
                </Detail>
              )}
            </dl>

            <section aria-labelledby="profile-access-heading" className="space-y-2">
              <h3 id="profile-access-heading" className="font-medium">
                Accès aux projets
              </h3>
              {accesses.length > 0 ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    Vous voyez les projets et les appels d’offres de ces directions et divisions.
                  </p>
                  <ul className="divide-y rounded-md border text-sm">
                    {accesses.map(access => {
                      const accessDirection = access.directionId ? directionMap.get(access.directionId) : null;
                      const accessDivision = access.divisionId ? divisionMap.get(access.divisionId) : null;
                      return (
                        <li key={access.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:justify-between">
                          <span className="font-medium">
                            {accessDirection
                              ? `${accessDirection.name} (${accessDirection.abbreviation})`
                              : 'Direction inconnue'}
                          </span>
                          <span className="text-muted-foreground">
                            {accessDivision
                              ? `${accessDivision.name} (${accessDivision.abbreviation})`
                              : 'Toutes les divisions'}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Aucun accès particulier : votre rôle détermine ce que vous voyez.
                </p>
              )}
            </section>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
