
'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/stores/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import type { User } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Edit, Trash2, Users as UsersIcon, KeyRound, Search } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { withAuth } from '@/hooks/withAuth';

function UsersPage() {
  const { toast } = useToast();
  const { handleApiError, showSuccess } = useErrorHandler();
  const { user, allUsers, fetchUsers, deleteUser } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedDirection, setSelectedDirection] = useState('all');
  const [selectedDivision, setSelectedDivision] = useState('all');

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const uniqueRoles = useMemo(() => {
    const roles = new Set(allUsers.map(u => u.role));
    return Array.from(roles).sort();
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    return allUsers.filter(u => {
      const matchesSearch = searchTerm === '' || u.fullName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesRole = selectedRole === 'all' || u.role === selectedRole;
      const matchesDirection = selectedDirection === 'all' || u.directionId === selectedDirection;
      const matchesDivision = selectedDivision === 'all' || u.divisionId === selectedDivision;
      return matchesSearch && matchesRole && matchesDirection && matchesDivision;
    });
  }, [allUsers, searchTerm, selectedRole, selectedDirection, selectedDivision]);

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;
    
    try {
      await deleteUser(deletingUser.id);
      await fetchUsers(); // Use fetchUsers from the user store
      showSuccess('Supprimé', "L'utilisateur a été supprimé.");
    } catch (error) {
      console.error('Error deleting user:', error);
      const errorDetails = handleApiError(error, 'suppression utilisateur');
      toast({
        variant: 'destructive',
        title: 'Erreur',
        description: errorDetails.userMessage,
      });
    } finally {
      setDeletingUser(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <UsersIcon className="w-8 h-8 text-primary" />
              <div>
                <CardTitle>Liste des Utilisateurs ({filteredUsers.length})</CardTitle>
                <CardDescription>Liste de tous les utilisateurs du système. Utilisez les filtres pour affiner votre recherche.</CardDescription>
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
          <div className="flex flex-col md:flex-row gap-4 mb-4 p-4 border rounded-lg bg-muted/50">
            <div className="grid gap-2 flex-1">
              <Label htmlFor="search-filter">Recherche</Label>
              <Input
                id="search-filter"
                placeholder="Rechercher par nom..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="role-filter">Rôle</Label>
              <Select value={selectedRole} onValueChange={setSelectedRole}>
                <SelectTrigger id="role-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les rôles</SelectItem>
                  {uniqueRoles.map(role => (
                    <SelectItem key={role} value={role}>{role}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="direction-filter">Direction</Label>
              <Select value={selectedDirection} onValueChange={setSelectedDirection}>
                <SelectTrigger id="direction-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les directions</SelectItem>
                  {directions.map(dir => (
                    <SelectItem key={dir.id} value={dir.id}>{dir.abbreviation}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 flex-1">
              <Label htmlFor="division-filter">Division</Label>
              <Select value={selectedDivision} onValueChange={setSelectedDivision}>
                <SelectTrigger id="division-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes les divisions</SelectItem>
                  {divisions.map(div => (
                    <SelectItem key={div.id} value={div.id}>{div.abbreviation}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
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
                {filteredUsers.map((u) => {
                  const directionAbbr = directionMap.get(u.directionId || '') || u.directionId || 'N/A';
                  const divisionAbbr = divisionMap.get(u.divisionId || '');
                  const isSelf = user && u.id === user.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.fullName}</TableCell>
                      <TableCell><Badge variant="secondary">{u.role}</Badge></TableCell>
                      <TableCell>
                        {directionAbbr}
                        {divisionAbbr && <span className="text-muted-foreground text-xs"> {'>'} {divisionAbbr}</span>}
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
