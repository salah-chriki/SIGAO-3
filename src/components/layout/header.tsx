'use client';
import { TransitionLink } from '@/components/shared/transition-link';
import { AccountMenu } from '@/components/layout/account-menu';
import Image from 'next/image';
import { FileText, Menu, Search, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { routeIcon } from '@/lib/route-icons';
import { PAGE_GUTTER, PAGE_WIDTH } from '@/lib/page-frames';
import { NotificationsPopover } from './notifications-popover';
import { AlertsPopover } from './alerts-popover';
import { useAuthStore } from '@/stores/auth-store';
import { createElement, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { hasUserPermission } from '@/lib/user-permissions';

type NavItem = { href: string; label: string };

// One label per route, whatever the role, so users and support staff talk about the same screen (WCAG 3.2.4).
const NAV = {
  dashboard: { href: '/dashboard', label: 'Tableau de bord' },
  users: { href: '/users', label: 'Utilisateurs' },
  projects: { href: '/projects-cadres', label: 'Projets' },
  daos: { href: '/daos', label: 'Appels d’offres' },
  overview: { href: '/overview', label: 'Suivi processus' },
  reports: { href: '/reports', label: 'Rapports' },
  // the bottleneck report, for FunctionalAdmin, who has no « Rapports » (Admin and Consultant reach it from there)
  bottlenecks: { href: '/reports/goulets', label: 'Délais et goulets' },
} satisfies Record<string, NavItem>;

const navItemsByRole: Record<string, NavItem[]> = {
  Admin: [NAV.dashboard, NAV.users, NAV.projects, NAV.daos, NAV.overview, NAV.reports],
  FunctionalAdmin: [NAV.users, NAV.bottlenecks],
  Consultant: [NAV.dashboard, NAV.projects, NAV.daos, NAV.overview, NAV.reports],
  ST: [NAV.dashboard, NAV.projects, NAV.daos],
  SM: [NAV.dashboard, NAV.daos, NAV.overview],
  // These roles work from their dashboard; give them a visible way back to it.
  CE: [NAV.dashboard],
  SB: [NAV.dashboard],
  SOR: [NAV.dashboard],
  TP: [NAV.dashboard],
};

/** The destination's icon; in the accent colour on the current section, beside its neutral fill and aria-current. */
function NavIcon({ href, active, className }: { href: string; active: boolean; className?: string }) {
  return createElement(routeIcon(href) ?? FileText, {
    className: cn('size-4 shrink-0', active ? 'text-primary-text' : 'text-muted-foreground', className),
    'aria-hidden': true,
  });
}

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

/**
 * "Aller à un appel d’offres": a reference or a few words from anywhere, opening the list filtered on them
 * (/daos?q=…), instead of going to the list and typing there. Wide screens only; the list has its own search.
 */
function DaoQuickSearch({ className }: { className: string }) {
  const router = useRouter();
  const [text, setText] = useState('');
  return (
    <form
      role="search"
      aria-label="Rechercher un appel d’offres"
      className={className}
      onSubmit={event => {
        event.preventDefault();
        const query = text.trim();
        if (!query) return;
        router.push(`/daos?q=${encodeURIComponent(query)}`);
        setText('');
      }}
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={text}
          onChange={event => setText(event.target.value)}
          placeholder="Référence, titre…"
          aria-label="Rechercher un appel d’offres (référence, titre, initiateur)"
          className="h-9 w-52 pl-8"
        />
      </div>
    </form>
  );
}

export function Header() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const menuButton = useRef<HTMLButtonElement>(null);

  // Close mobile menu on route change
  const [menuPathname, setMenuPathname] = useState(pathname);
  if (menuPathname !== pathname) {
    setMenuPathname(pathname);
    setIsMobileMenuOpen(false);
  }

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

  // Prioritize readable destinations when the account name and search compete for laptop space.
  const manyItems = currentNavItems.length > 4;
  const crowded = currentNavItems.length >= 3;

  const navLinks = currentNavItems.map(item => {
    const active = isActive(item.href, pathname);
    return (
      <TransitionLink
        key={item.href}
        href={item.href}
        aria-current={active ? 'page' : undefined}
        title={item.label}
        className={cn(
          'flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active && 'bg-muted hover:bg-muted'
        )}
      >
        <NavIcon href={item.href} active={active} />
        <span>{item.label}</span>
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
      <header
        onKeyDown={event => {
          if (event.key === 'Escape' && isMobileMenuOpen) {
            setIsMobileMenuOpen(false);
            menuButton.current?.focus();
          }
        }}
        className="sticky top-0 z-40 border-b bg-nav no-print"
      >
        <div className={cn(PAGE_WIDTH, PAGE_GUTTER, 'flex h-16 items-center gap-2 sm:gap-4')}>
          <TransitionLink
            href="/dashboard"
            className="flex items-center gap-2 transition-opacity hover:opacity-80"
            aria-label="ONSSA — Tableau de bord"
          >
            <Image
              src="/images/onssa.png"
              alt=""
              width={110}
              height={110}
              className="w-20 object-contain sm:w-28"
              priority
            />
          </TransitionLink>

          {/* Main Navigation */}
          {currentNavItems.length > 0 && (
            <nav
              aria-label="Navigation principale"
              className={cn('hidden min-w-0 items-center', manyItems ? 'xl:flex' : 'lg:flex')}
            >
              <div className="flex items-center gap-1">{navLinks}</div>
            </nav>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {currentNavItems.some(item => item.href === NAV.daos.href) && (
              <DaoQuickSearch className={manyItems ? 'hidden 2xl:block' : 'hidden xl:block'} />
            )}
            <AlertsPopover />
            <NotificationsPopover />
            <AccountMenu
              nameClassName={manyItems ? 'lg:hidden 3xl:block' : crowded ? 'lg:hidden 2xl:block' : undefined}
            />

            {/* Mobile Menu Button */}
            {currentNavItems.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                ref={menuButton}
                className={manyItems ? 'xl:hidden' : 'lg:hidden'}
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
                <span className="hidden sm:inline">Menu</span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMobileMenuOpen && currentNavItems.length > 0 && (
          <nav
            id="mobile-navigation"
            aria-label="Navigation principale"
            className={cn(
              'max-h-[calc(100dvh-4rem)] overflow-y-auto border-t bg-nav px-4 py-2',
              manyItems ? 'xl:hidden' : 'lg:hidden'
            )}
          >
            <div className="flex flex-col space-y-1">
              {currentNavItems.map(item => {
                const active = isActive(item.href, pathname);
                return (
                  <TransitionLink
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-3 text-base font-medium text-foreground transition-colors hover:bg-muted-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active && 'bg-muted hover:bg-muted'
                    )}
                  >
                    <NavIcon href={item.href} active={active} className="size-5" />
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
