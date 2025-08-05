
"use client";

import { useUserStore } from '@/stores/user-store';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useRouter } from 'next/navigation';
import { Skeleton } from '../ui/skeleton';
import { useDirectionStore } from '@/stores/direction-store';
import { useMemo, useTransition } from 'react';
import { useHasHydrated } from '@/hooks/use-has-hydrated';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LogOut, User as UserIcon } from 'lucide-react';
import { logout } from '@/lib/actions';
import { useProjectStore } from '@/stores/project-store';
import { useProjectMasterStore } from '@/stores/project-master-store';
import { useNotificationStore } from '@/stores/notification-store';
import { useDivisionStore } from '@/stores/division-store';


export function RoleSwitcher() {
  const hasHydrated = useHasHydrated();
  const { currentUser, allUsers, setCurrentUser } = useUserStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();


  const directionMap = useMemo(() => new Map((directions || []).map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map((divisions || []).map(d => [d.id, d.abbreviation])), [divisions]);  


  const handleValueChange = async (userId: string) => {
    const user = allUsers.find(u => u.id === userId);
    if (user) {
      setCurrentUser(user);
      if(user.id)
            await useNotificationStore.getState().fetchNotifications(user.id);
      router.refresh();
    }
  };
  
  const handleLogout = () => {
    startTransition(async () => {
        await logout();
        
        // Clear all client-side stores
        useProjectStore.getState().reset();
        useProjectMasterStore.getState().reset();
        useNotificationStore.getState().reset();
        setCurrentUser(null);

        router.push('/');
    });
  };

  if (!hasHydrated || !currentUser || !currentUser.fullName) {
    return (
      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
        <Skeleton className="h-12 w-12 rounded-full" />
      </div>
    );
  }

  const directionAbbr = currentUser.directionId ? directionMap.get(currentUser.directionId) : null;
  const divisionAbbr = currentUser.divisionId ? divisionMap.get(currentUser.divisionId) : null;

  return (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <div className="flex items-center gap-3 cursor-pointer">
                <div className="text-right hidden sm:block">
                    <p className="font-semibold text-sm">{currentUser.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {currentUser.role}
                      {directionAbbr ? ` - ${directionAbbr}` : ''}
                      {divisionAbbr ? ` > ${divisionAbbr}` : ''}
                    </p>
                </div>
                 <Avatar className="h-11 w-11 border-2 border-primary/50 hover:border-primary focus:ring-accent transition-colors">
                    <AvatarImage src={`https://placehold.co/48x48.png?text=${currentUser.fullName.charAt(0)}`} data-ai-hint="avatar profile" />
                    <AvatarFallback>{currentUser.fullName.charAt(0)}</AvatarFallback>
                </Avatar>
            </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
             <DropdownMenuLabel>
                <p className="font-semibold text-sm">{currentUser.fullName}</p>
                <p className="text-xs text-muted-foreground font-normal">{currentUser.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
             <DropdownMenuLabel className="text-xs font-normal">Changer d'utilisateur</DropdownMenuLabel>
             {allUsers.map((user) => {
                const userDirectionAbbr = user.directionId ? directionMap.get(user.directionId) : '';
                return (
                     <DropdownMenuItem key={user.id} onSelect={() => handleValueChange(user.id)} className="cursor-pointer">
                       <UserIcon className="mr-2" />
                        {user.fullName} ({user.role}{userDirectionAbbr ? ` - ${userDirectionAbbr}` : ''})
                    </DropdownMenuItem>
                );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:bg-destructive/10 focus:text-destructive cursor-pointer">
                <LogOut className="mr-2" />
                <span>Se déconnecter</span>
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
  );
}
