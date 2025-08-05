
'use client';

import { useState, useMemo } from 'react';
import { useUserStore } from '@/stores/user-store';
import { useToast } from '@/hooks/use-toast';
import type { User, UserRole } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, Users as UsersIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { addUser as addUserAction, updateUser as updateUserAction, deleteUser as deleteUserAction } from '@/lib/actions';
import { useAuthStore } from '@/stores/auth-store';
import { withAuth } from '@/hooks/withAuth';

const userRoles: UserRole[] = ["Admin", "ST", "SM", "CE", "SB", "SOR", "TP"];

function UsersPage() {
  const { toast } = useToast();
  const { allUsers, fetchAllUsers } = useUserStore();
  const { user } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('ST');
  const [directionId, setDirectionId] = useState('');
  const [divisionId, setDivisionId] = useState('');
  
  const [availableDivisions, setAvailableDivisions] = useState(divisions);

  const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map(divisions.map(d => [d.id, d.abbreviation])), [divisions]);

  const handleDirectionChange = (newDirectionId: string) => {
    setDirectionId(newDirectionId);
    setDivisionId('');
    setAvailableDivisions(divisions.filter(d => d.directionId === newDirectionId));
  };

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setRole('ST');
    setDirectionId('');
    setDivisionId('');
    setAvailableDivisions([]);
    setEditingUser(null);
  };

  const openDialog = (user: User | null) => {
    if (user) {
      setEditingUser(user);
      setFullName(user.fullName);
      setEmail(user.email);
      setRole(user.role);
      const userDirection = user.directionId || '';
      setDirectionId(userDirection);
      if (userDirection) {
        setAvailableDivisions(divisions.filter(d => d.directionId === userDirection));
      }
      setDivisionId(user.divisionId || '');
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    if (!fullName || !role || !email) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'Le nom, l\'email et le rôle sont obligatoires.' });
      return;
    }
    
    const isDirectionalRole = role !== 'Admin';
    if (isDirectionalRole && (!directionId)) {
      toast({ variant: 'destructive', title: 'Erreur', description: 'La direction est obligatoire pour ce rôle.' });
      return;
    }

    const userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>> = {
      fullName,
      email,
      role,
      directionId: isDirectionalRole ? directionId : undefined,
      divisionId: isDirectionalRole && divisionId ? divisionId : undefined,
      isActive: true,
      password: 'password' // Default password
    };
    
    if (editingUser) {
      await updateUserAction(editingUser.id, userData);
      toast({ title: 'Succès', description: 'Utilisateur mis à jour.' });
    } else {
      await addUserAction(userData);
      toast({ title: 'Succès', description: 'Utilisateur créé.' });
    }

    await fetchAllUsers();
    setIsDialogOpen(false);
    resetForm();
  };

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;
    await deleteUserAction(deletingUser.id);
    await fetchAllUsers();
    toast({ title: 'Supprimé', description: "L'utilisateur a été supprimé." });
    setDeletingUser(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-headline">Gestion des Utilisateurs</h1>
          <p className="text-muted-foreground">Créer, consulter, modifier et supprimer des utilisateurs.</p>
        </div>
        <Button onClick={() => openDialog(null)}>
          <PlusCircle className="mr-2 h-4 w-4" /> Créer un Utilisateur
        </Button>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) resetForm(); setIsDialogOpen(open); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingUser ? "Modifier l'Utilisateur" : 'Créer un Nouvel Utilisateur'}</DialogTitle>
            <DialogDescription>Remplissez les informations ci-dessous.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="fullName">Nom complet</Label>
                <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Rôle</Label>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{userRoles.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {(role !== 'Admin') && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="direction">Direction</Label>
                  <Select value={directionId} onValueChange={handleDirectionChange}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                    <SelectContent>{directions.filter(d => d.id !== 'dir-admin').map(d => <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="division">Division</Label>
                  <Select value={divisionId} onValueChange={setDivisionId} disabled={!directionId}>
                    <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                    <SelectContent>{availableDivisions.map(d => <SelectItem key={d.id} value={d.id}>{d.abbreviation}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Annuler</Button></DialogClose>
             <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button type="button" disabled={!fullName || !role || !email || ((role !== 'Admin') && !directionId)}>Sauvegarder</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirmer les modifications ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Vous êtes sur le point de sauvegarder les informations de cet utilisateur. Voulez-vous continuer ?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                         <AlertDialogAction onClick={handleSave}>Confirmer</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <Card>
        <CardHeader>
            <div className="flex items-center gap-4">
                <UsersIcon className="w-8 h-8 text-primary" />
                <div>
                    <CardTitle>Liste des Utilisateurs</CardTitle>
                    <CardDescription>Liste de tous les utilisateurs du système.</CardDescription>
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
                            <Button variant="ghost" size="icon" onClick={() => openDialog(u)}>
                              <Edit className="h-4 w-4" /><span className="sr-only">Modifier</span>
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
