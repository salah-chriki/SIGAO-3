'use client';

import { clearDrafts } from '@/lib/form-drafts';
import { useAuthStore } from '@/stores/auth-store';
import Link from 'next/link';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LogOut, User as UserIcon } from 'lucide-react';
import { Skeleton } from '../ui/skeleton';
import { getRoleLabel } from '@/lib/role-labels';

export function AccountMenu() {
  const { user, logoutAction } = useAuthStore();

  if (!user) {
    return (
      // The trigger's box: name and role (from sm), then the 40 px avatar
      <div className="flex items-center gap-3">
        <div className="hidden space-y-1 sm:block">
          <Skeleton className="ml-auto h-4 w-28 rounded-full" />
          <Skeleton className="ml-auto h-3 w-20 rounded-full" />
        </div>
        <Skeleton className="size-10 rounded-full" />
      </div>
    );
  }

  return (
    // Not modal: a modal menu marks the whole page aria-hidden while focusable elements stay in it (axe)
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        {/* A real button: reachable with Tab and opened with Enter/Space. It used to be a div, which keyboard users
            could not reach and on which the menu's ARIA attributes were invalid. */}
        <button
          type="button"
          aria-label={`Menu du compte : ${user.fullName}`}
          className="flex items-center gap-3 rounded-md text-left ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="hidden text-right sm:block">
            <span className="block text-sm font-semibold">{user.fullName}</span>
            <span className="block text-xs text-muted-foreground">
              {getRoleLabel(user.role)}
              {user.directionAbbreviation ? ` - ${user.directionAbbreviation}` : ''}
              {user.divisionAbbreviation ? ` > ${user.divisionAbbreviation}` : ''}
            </span>
          </span>
          <Avatar className="size-10 border border-input transition-colors hover:border-primary">
            <AvatarFallback>{user.fullName.charAt(0)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <p className="font-semibold text-sm">{user.fullName}</p>
          <p className="text-xs text-muted-foreground font-normal">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {/* A link, so it can be opened in a new tab. "Paramètres" and "Support" were removed: they led nowhere. */}
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon aria-hidden="true" />
            <span>Profil</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => {
            // Explicit sign-out: remove this user's form drafts (an expired session keeps them)
            if (user?.id) clearDrafts(user.id);
            void logoutAction();
          }}
        >
          <LogOut aria-hidden="true" />
          <span>Se déconnecter</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
