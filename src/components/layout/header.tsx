'use client';
import { TransitionLink } from '@/components/shared/transition-link';
import { AccountMenu } from '@/components/layout/account-menu';
import Image from 'next/image';
import { Users, FolderKanban, AreaChart, LayoutDashboard, Library, Network, Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { PAGE_GUTTER, PAGE_WIDTH } from '@/lib/page-frames';
import { NotificationsPopover } from './notifications-popover';
import { useAuthStore } from '@/stores/auth-store';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { hasUserPermission } from '@/lib/user-permissions';

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };

// One label per route, whatever the role, so users and support staff talk about the same screen (WCAG 3.2.4).
const NAV = {
  dashboard: { href: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  users: { href: '/users', label: 'Utilisateurs', icon: Users },
  projects: { href: '/projects-cadres', label: 'Projets', icon: Library },
  daos: { href: '/daos', label: 'Appels d’offres', icon: FolderKanban },
  overview: { href: '/overview', label: 'Suivi processus', icon: Network },
  reports: { href: '/reports', label: 'Rapports', icon: AreaChart },
} satisfies Record<string, NavItem>;

const navItemsByRole: Record<string, NavItem[]> = {
  Admin: [NAV.dashboard, NAV.users, NAV.projects, NAV.daos, NAV.overview, NAV.reports],
  FunctionalAdmin: [NAV.users],
  Consultant: [NAV.dashboard, NAV.projects, NAV.daos, NAV.overview, NAV.reports],
  ST: [NAV.dashboard, NAV.projects, NAV.daos],
  SM: [NAV.dashboard, NAV.daos, NAV.overview],
  // These roles work from their dashboard; give them a visible way back to it.
  CE: [NAV.dashboard],
  SB: [NAV.dashboard],
  SOR: [NAV.dashboard],
  TP: [NAV.dashboard],
};

/** A section stays highlighted on its detail pages, e.g. "Appels d’offres" on /dao/123. */
function isActive(href: string, pathname: string): boolean {
  if (pathname === href) return true;
  if (href === '/dashboard') return false;
  if (href === '/daos' && pathname.startsWith('/dao/')) return true;
  return pathname.startsWith(`${href}/`);
}

function skipToContent(event: React.MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById('main-content') ?? document.querySelector('main');
  if (!target) return;
  event.preventDefault();
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  (target as HTMLElement).focus();
  target.scrollIntoView();
}

export function Header() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  if (!user) {
    return null; // Don't render header on login page or while loading
  }

  const permissionAwareItems = [...(navItemsByRole[user?.role] || [])];

  if (hasUserPermission(user, 'ManageUsers') && !permissionAwareItems.some(item => item.href === '/users')) {
    permissionAwareItems.push(NAV.users);
  }

  const currentNavItems = permissionAwareItems.filter(item => {
    if (item.href === '/users') {
      return hasUserPermission(user, 'ManageUsers');
    }

    return true;
  });

  const NavContent = () =>
    currentNavItems.map(item => {
      const active = isActive(item.href, pathname);
      return (
        <TransitionLink
          key={item.href}
          href={item.href}
          aria-current={active ? 'page' : undefined}
          title={item.label}
          className={cn(
            'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary whitespace-nowrap',
            active && 'bg-muted text-primary'
          )}
        >
          <item.icon className="h-4 w-4" aria-hidden="true" />
          {/* Icon-only between md and lg, but the label stays available to screen readers (WCAG 2.4.4) */}
          <span className="sr-only lg:not-sr-only">{item.label}</span>
        </TransitionLink>
      );
    });

  return (
    <>
      <a
        href="#main-content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg no-print"
      >
        Aller au contenu principal
      </a>
      <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 no-print">
        <div className={cn(PAGE_WIDTH, PAGE_GUTTER, 'flex h-16 items-center gap-4')}>
          <TransitionLink
            href="/dashboard"
            className="flex items-center gap-2 transition-opacity hover:opacity-80"
            aria-label="ONSSA — Tableau de bord"
          >
            <Image src="/images/onssa.png" alt="" width={110} height={110} className="object-contain" priority />
          </TransitionLink>

          {/* Main Navigation */}
          {currentNavItems.length > 0 && (
            <nav aria-label="Navigation principale" className="hidden md:flex items-center overflow-x-auto">
              <ScrollArea className="max-w-[calc(100vw-350px)] whitespace-nowrap">
                <div className="flex items-center space-x-1">
                  <NavContent />
                </div>
              </ScrollArea>
            </nav>
          )}

          <div className="ml-auto flex items-center gap-2">
            <NotificationsPopover />
            <AccountMenu />

            {/* Mobile Menu Button */}
            {currentNavItems.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                aria-label={isMobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-navigation"
              >
                {isMobileMenuOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Menu className="h-5 w-5" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMobileMenuOpen && currentNavItems.length > 0 && (
          <nav
            id="mobile-navigation"
            aria-label="Navigation principale"
            className="md:hidden border-t bg-muted/30 px-4 py-2"
          >
            <div className="flex flex-col space-y-1">
              {currentNavItems.map(item => {
                const active = isActive(item.href, pathname);
                return (
                  <TransitionLink
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-3 text-base font-medium text-muted-foreground transition-colors hover:text-primary',
                      active && 'bg-card text-primary shadow-sm'
                    )}
                  >
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                    {item.label}
                  </TransitionLink>
                );
              })}
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
