
'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import type { User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, Users as UsersIcon, KeyRound } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';

function UsersPage() {
  const { toast } = useToast();
  const { user, allUsers, fetchUsers, deleteUser } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;
    await deleteUser(deletingUser.id);
    await fetchUsers(); // Use fetchUsers from the user store
    toast({ title: 'Supprimé', description: "L'utilisateur a été supprimé." });
    setDeletingUser(null);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex justify-between">
            <div className="flex items-center gap-4">
              <UsersIcon className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Liste des Utilisateurs</CardTitle>
                <CardDescription>Liste de tous les utilisateurs du système.</CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/dashboard/admin/users/reset-password">
                  <KeyRound className="mr-2 h-4 w-4" /> Réinitialiser un mot de passe
                </Link>
              </Button>
              <Button asChild>
                <Link href="/dashboard/admin/users/manage">
                  <PlusCircle className="mr-2 h-4 w-4" /> Créer un utilisateur
                </Link>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[600px]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Rôle</TableHead>
                  <TableHead>Direction / Division</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allUsers.map((u) => {
                  const directionAbbr = directionMap.get(u.directionId || '') || u.directionId || 'N/A';
                  const divisionAbbr = divisionMap.get(u.divisionId || '');
                  const isSelf = user && u.id === user.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.fullName}</TableCell>
                      <TableCell><Badge variant="secondary">{u.role}</Badge></TableCell>
                      <TableCell>
                        {directionAbbr}
                        {divisionAbbr && <span className="text-muted-foreground text-xs"> &gt; {divisionAbbr}</span>}
                      </TableCell>
                      {!isSelf && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button variant="ghost" size="icon" asChild>
                              <Link href={`/dashboard/admin/users/manage?id=${u.id}`}>
                                <Edit className="h-4 w-4" /><span className="sr-only">Modifier</span>
                              </Link>
                            </Button>
                            <AlertDialog onOpenChange={(open) => !open && setDeletingUser(null)}>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeletingUser(u)}>
                                  <Trash2 className="h-4 w-4" /><span className="sr-only">Supprimer</span>
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Êtes-vous sûr?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Cette action est irréversible. L'utilisateur "{deletingUser?.fullName}" sera définitivement supprimé.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                                  <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive hover:bg-destructive/90">Supprimer</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

export default withAuth(UsersPage, ['Admin']);
