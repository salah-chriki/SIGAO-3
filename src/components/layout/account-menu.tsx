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
import { Building2, CalendarClock, ClipboardList, LogOut, MessageSquareText, ScrollText, User as UserIcon } from 'lucide-react';
import { hasUserPermission } from '@/lib/user-permissions';
import { Skeleton } from '../ui/skeleton';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { cn } from '@/lib/utils';

/** `nameClassName`: extra classes for the name beside the avatar, e.g. to hide it where the header is full. */
export function AccountMenu({ nameClassName }: { nameClassName?: string }) {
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
          {/* One line each: a long name is cut with an ellipsis (it is in the menu in full) instead of wrapping and
              pushing the header taller */}
          <span className={cn('hidden max-w-44 text-right sm:block xl:max-w-64', nameClassName)}>
            <span className="block truncate text-sm font-semibold">{user.fullName}</span>
            <span className="block truncate text-xs text-muted-foreground">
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
          <p className="break-words text-sm font-semibold">{user.fullName}</p>
          <p className="break-all text-xs font-normal text-muted-foreground">{user.email}</p>
          <p className="mt-1 text-xs font-normal text-muted-foreground">{getRoleFullName(user.role)}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {/* A link, so it can be opened in a new tab. "Paramètres" and "Support" were removed: they led nowhere. */}
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon aria-hidden="true" />
            <span>Mon profil</span>
          </Link>
        </DropdownMenuItem>
        {/* The user consultation before production: everyone answers; reviewers also reach the contributions */}
        <DropdownMenuItem asChild>
          <Link href="/consultation">
            <MessageSquareText aria-hidden="true" />
            <span>Consultation SIGAO</span>
          </Link>
        </DropdownMenuItem>
        {(user.role === 'Admin' || hasUserPermission(user, 'ReviewFeedback')) && (
          <DropdownMenuItem asChild>
            <Link href="/admin/consultation">
              <ClipboardList aria-hidden="true" />
              <span>Contributions reçues</span>
            </Link>
          </DropdownMenuItem>
        )}
        {/* Administration screens: kept out of the main navigation, which is already full for the Admin */}
        {user.role === 'Admin' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/admin/organisation">
                <Building2 aria-hidden="true" />
                <span>Organisation</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/admin/journal">
                <ScrollText aria-hidden="true" />
                <span>Journal d’audit</span>
              </Link>
            </DropdownMenuItem>
          </>
        )}
        {/* The working-day calendar and the wait thresholds: the functional administrator maintains them */}
        {(user.role === 'Admin' || user.role === 'FunctionalAdmin') && (
          <>
            {user.role === 'FunctionalAdmin' && <DropdownMenuSeparator />}
            <DropdownMenuItem asChild>
              <Link href="/admin/calendrier">
                <CalendarClock aria-hidden="true" />
                <span>Calendrier et seuils</span>
              </Link>
            </DropdownMenuItem>
          </>
        )}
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
