
"use client";

import { useAuthStore } from '@/stores/auth-store';
import { useRouter } from 'next/navigation';
import { useMemo, useTransition } from 'react';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LogOut, User as UserIcon, LifeBuoy, Settings } from 'lucide-react';
import { useDirectionStore } from '@/stores/direction-store';
import { useDivisionStore } from '@/stores/division-store';
import { Skeleton } from '../ui/skeleton';

export function RoleSwitcher() {
  const { user, logout } = useAuthStore();
  const { directions } = useDirectionStore();
  const { divisions } = useDivisionStore();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const directionMap = useMemo(() => new Map((directions || []).map(d => [d.id, d.abbreviation])), [directions]);
  const divisionMap = useMemo(() => new Map((divisions || []).map(d => [d.id, d.abbreviation])), [divisions]);

  const handleLogout = () => {
    startTransition(() => {
        logout();
        router.push('/login');
    });
  };

  if (!user) {
    return (
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-32" />
        <Skeleton className="h-12 w-12 rounded-full" />
      </div>
    );
  }

  const directionAbbr = user.directionId ? directionMap.get(user.directionId) : null;
  const divisionAbbr = user.divisionId ? divisionMap.get(user.divisionId) : null;

  return (
    <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <div className="flex items-center gap-3 cursor-pointer">
                <div className="text-right hidden sm:block">
                    <p className="font-semibold text-sm">{user.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {user.role}
                      {directionAbbr ? ` - ${directionAbbr}` : ''}
                      {divisionAbbr ? ` > ${divisionAbbr}` : ''}
                    </p>
                </div>
                 <Avatar className="h-11 w-11 border-2 border-primary/50 hover:border-primary focus:ring-accent transition-colors">
                    <AvatarImage src={`https://placehold.co/48x48.png?text=${user.fullName.charAt(0)}`} data-ai-hint="avatar profile" />
                    <AvatarFallback>{user.fullName.charAt(0)}</AvatarFallback>
                </Avatar>
            </div>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
             <DropdownMenuLabel>
                <p className="font-semibold text-sm">{user.fullName}</p>
                <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="cursor-pointer">
                <UserIcon className="mr-2 h-4 w-4" />
                <span>Profil</span>
            </DropdownMenuItem>
             <DropdownMenuItem className="cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                <span>Paramètres</span>
            </DropdownMenuItem>
            <DropdownMenuItem className="cursor-pointer">
                <LifeBuoy className="mr-2 h-4 w-4" />
                <span>Support</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:bg-destructive/10 focus:text-destructive cursor-pointer">
                <LogOut className="mr-2 h-4 w-4" />
                <span>Se déconnecter</span>
            </DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
  );
}
