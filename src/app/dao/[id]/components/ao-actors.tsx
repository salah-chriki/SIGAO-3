'use client';

import React, { useEffect, useState, useMemo } from 'react';
import type { Project, User } from '@/lib/types';
import { useProjectStore } from '@/stores/project-store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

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
  const fetchProjectActors = useProjectStore(state => state.fetchProjectActors);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    fetchProjectActors(project.id)
      .then(data => {
        if (mounted) {
          const sortedActors = (data || []).sort((a, b) => getRolePriority(a.role) - getRolePriority(b.role));
          setActors(sortedActors);
        }
      })
      .catch(() => {
        if (mounted) setActors([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [project.id, fetchProjectActors]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Les acteurs</CardTitle>
        <CardDescription>
          Liste des utilisateurs associés à cet Appel d'Offre (initiateur et contributeurs).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-muted-foreground text-center py-4">Chargement des acteurs...</p>
        ) : actors && actors.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Acteur</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>Direction / Division</TableHead>
                <TableHead>Email</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {actors.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.fullName}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{u.role}</Badge>
                  </TableCell>
                  <TableCell>
                    {u.directionAbbreviation}
                    {u.divisionAbbreviation && (
                      <span className="text-muted-foreground text-xs">
                        {' '}
                        {'>'} {u.divisionAbbreviation}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{u.email}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground text-center py-4">Aucun acteur identifié pour cet appel d'offres.</p>
        )}
      </CardContent>
    </Card>
  );
}
