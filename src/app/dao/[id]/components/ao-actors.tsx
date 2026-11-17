'use client';

import React, { useEffect, useState } from 'react';
import type { Project, User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RoleBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingRegion, TableSkeleton } from '@/components/ui/loading-skeletons';
import { LoadError } from '@/components/shared/load-error';
import { Users } from 'lucide-react';
import { OrgUnit } from '@/components/shared/org-unit';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';

const ROLE_PRIORITY: Record<string, number> = {
  ST: 1,
  SM: 2,
  CE: 3,
  SB: 4,
  SOR: 5,
  TP: 6,
};

const getRolePriority = (role: string | undefined): number => {
  return ROLE_PRIORITY[role || ''] ?? 999; // 999 for unknown roles (sorts last)
};

interface AoActorsProps {
  project: Project;
}

export function AoActors({ project }: AoActorsProps) {
  const [actors, setActors] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed load is said as such: it used to read « Aucun acteur identifié », as if the DAO had none
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fetchProjectActors = useProjectStore(state => state.fetchProjectActors);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setFailed(false);
    fetchProjectActors(project.id!)
      .then(data => {
        if (mounted) {
          const sortedActors = (data || []).sort((a, b) => getRolePriority(a.role) - getRolePriority(b.role));
          setActors(sortedActors);
        }
      })
      .catch(() => {
        if (mounted) {
          setActors([]);
          setFailed(true);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [project.id, fetchProjectActors, attempt]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Les acteurs</CardTitle>
        <CardDescription>Les utilisateurs associés à cet appel d’offres (initiateur et contributeurs).</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          // The table's own columns, so nothing jumps when the actors arrive
          <LoadingRegion label="Chargement des acteurs">
            <TableSkeleton
              columns={[
                {},
                { badge: true },
                { className: 'hidden sm:table-cell' },
                { className: 'hidden md:table-cell' },
              ]}
              rows={3}
            />
          </LoadingRegion>
        ) : failed ? (
          <LoadError title="Les acteurs n’ont pas pu être chargés" onRetry={() => setAttempt(n => n + 1)} />
        ) : actors && actors.length > 0 ? (
          <Table containerClassName="rounded-md border" scrollLabel="Les acteurs">
            <TableHeader>
              <TableRow>
                <TableHead>Acteur</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead className="hidden whitespace-nowrap sm:table-cell">Direction / Division</TableHead>
                <TableHead className="hidden md:table-cell">E-mail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {actors.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.fullName}</TableCell>
                  <TableCell>
                    {/* The role code alone (« SB ») meant nothing to most readers: full name on hover, like /daos */}
                    {u.role ? (
                      <RoleBadge>
                        <abbr title={getRoleFullName(u.role)} className="no-underline">
                          {getRoleLabel(u.role)}
                        </abbr>
                      </RoleBadge>
                    ) : (
                      EMPTY_CELL
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <OrgUnit direction={u.directionAbbreviation} division={u.divisionAbbreviation} />
                  </TableCell>
                  <TableCell className="hidden break-all md:table-cell">
                    {u.email ? (
                      <a href={`mailto:${u.email}`} className="text-primary-text hover:underline">
                        {u.email}
                      </a>
                    ) : (
                      EMPTY_CELL
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyState compact icon={Users} title="Aucun acteur identifié pour cet appel d’offres" />
        )}
      </CardContent>
    </Card>
  );
}
