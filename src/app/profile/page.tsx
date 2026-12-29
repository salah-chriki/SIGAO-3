'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { KeyRound } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
      <Card>
        <CardHeader>
          <CardTitle>Informations du compte</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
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
                {/* the abbreviation shows first, then the full name: two lines on a phone, kept from the start */}
                <span className="block max-sm:min-h-10">
                  {direction ? `${direction.name} (${direction.abbreviation})` : user.directionAbbreviation}
                </span>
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
  );
}
