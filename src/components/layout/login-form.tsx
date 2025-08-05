
'use client';
import { useRouter } from 'next/navigation';
import { useUserStore } from '@/stores/user-store';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { FileCode2, LogIn, Loader2 } from 'lucide-react';
import { useState, useEffect, useTransition, useMemo } from 'react';
import { login } from '@/lib/actions';
import { useDirectionStore } from '@/stores/direction-store';
import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useNotificationStore } from '@/stores/notification-store';

export default function LoginForm() {
    const router = useRouter();
    const { allUsers, setCurrentUser, _hasHydrated, fetchAllUsers } = useUserStore();
    const [selectedUserId, setSelectedUserId] = useState<string | undefined>();
    const [isPending, startTransition] = useTransition();

    const { directions } = useDirectionStore();
    const directionMap = useMemo(() => new Map(directions.map(d => [d.id, d.abbreviation])), [directions]);

    useEffect(() => {
        if (_hasHydrated && allUsers.length > 0 && !selectedUserId) {
            setSelectedUserId(allUsers[0].id);
        }
    }, [allUsers, selectedUserId, _hasHydrated]);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        const user = allUsers.find(u => u.id === selectedUserId);
        if (user) {
            startTransition(async () => {
                await login(user.id);
                setCurrentUser(user);

                // Fetch data after login
                await useProjectStore.getState().fetchProjects();
                await useProjectMasterStore.getState().fetchProjectMasters();
                if(user.id) {
                  await useNotificationStore.getState().fetchNotifications(user.id);
                }
                
                const targetUrl = user.role === 'Admin' ? '/dashboard/admin' : '/dashboard';
                router.push(targetUrl);
            });
        }
    };

    return (
        <Card className="shadow-2xl">
            <CardHeader className="text-center">
                <FileCode2 className="mx-auto h-12 w-12 text-primary" />
                <CardTitle className="font-headline text-3xl mt-4">SIGAO</CardTitle>
                <CardDescription>Système Informatique de Gestion d'Appels d'Offres</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
                <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-2">
                        <Label htmlFor="role-select">Se connecter en tant que</Label>
                        <Select onValueChange={setSelectedUserId} value={selectedUserId} disabled={isPending || !_hasHydrated || allUsers.length === 0}>
                            <SelectTrigger id="role-select" className="w-full">
                                <SelectValue placeholder={!_hasHydrated ? "Chargement..." : "Sélectionner un utilisateur"} />
                            </SelectTrigger>
                            <SelectContent>
                                {allUsers.map(user => (
                                    <SelectItem key={user.id} value={user.id}>
                                        <div className="flex items-center gap-2">
                                            <span>{user.fullName}</span>
                                            <span className="text-muted-foreground">({user.role})</span>
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button type="submit" className="w-full bg-accent hover:bg-accent/90" disabled={!selectedUserId || isPending}>
                        {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                        {isPending ? 'Connexion...' : 'Se connecter'}
                    </Button>
                </form>
            </CardContent>
             <CardFooter>
                <p className="text-xs text-muted-foreground text-center w-full">
                    Cette page est une simulation. Sélectionnez un rôle et cliquez sur "Se connecter" pour accéder au tableau de bord correspondant.
                </p>
            </CardFooter>
        </Card>
    );
}
