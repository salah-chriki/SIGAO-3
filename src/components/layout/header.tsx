
"use client";
import { TransitionLink } from '@/components/shared/transition-link';
import { AccountMenu } from '@/components/layout/account-menu';
import { FileCode2, Users, FolderKanban, AreaChart, LayoutDashboard, Library, Network, List, Menu, X, Eye } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NotificationsPopover } from './notifications-popover';
import { useAuthStore } from '@/stores/auth-store';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';

const adminNavItems = [
  { href: '/dashboard', label: 'Vue d\'ensemble', icon: LayoutDashboard },
  { href: '/dashboard/admin/users', label: 'Utilisateurs', icon: Users },
  { href: '/projects-cadres', label: 'Projets', icon: Library },
  { href: '/daos', label: 'Supervision des appels d’offres', icon: FolderKanban },
  { href: '/dashboard/admin/overview', label: 'Suivi Processus', icon: Network },
  { href: '/dashboard/admin/reports', label: 'Rapports', icon: AreaChart },
];

const stNavItems = [
  { href: '/dashboard', label: 'Tableau de Bord', icon: LayoutDashboard },
  { href: '/projects-cadres', label: 'Projets', icon: Library },
  { href: '/daos', label: 'Appels d’offres des Directions', icon: List },
];

const smNavItems = [
  { href: '/dashboard', label: 'Tableau de Bord', icon: LayoutDashboard },
  { href: '/daos', label: 'Appels d’offres des Directions', icon: List },
  { href: '/dashboard/sm/overview', label: 'Suivi Processus', icon: Network }
];

const auditorNavItems = [
  { href: '/dashboard', label: 'Vue d\'ensemble', icon: LayoutDashboard },
  { href: '/dashboard/admin/users', label: 'Utilisateurs', icon: Users },
  { href: '/projects-cadres', label: 'Projets', icon: Library },
  { href: '/daos', label: 'Supervision AOs', icon: FolderKanban },
  { href: '/dashboard/admin/overview', label: 'Suivi Processus', icon: Network },
  { href: '/dashboard/admin/reports', label: 'Rapports', icon: AreaChart },
];

export function Header() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Close mobile menu on route change
  useEffect(() => {
    if (isMobileMenuOpen) {
      setIsMobileMenuOpen(false);
    }
  }, [pathname, isMobileMenuOpen]);

  if (!user) {
    return null; // Don't render header on login page or while loading
  }

  const navItemsByRole: Record<string, typeof adminNavItems> = {
    'Admin': adminNavItems,
    'Consultant': auditorNavItems,
    'ST': stNavItems,
    'SM': smNavItems,
  };

  const currentNavItems = navItemsByRole[user?.role] || [];

  const NavContent = () => currentNavItems.map(item => (
    <TransitionLink
      key={item.href}
      href={item.href}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary whitespace-nowrap",
        pathname === item.href && "bg-muted text-primary"
      )}
    >
      <item.icon className="h-4 w-4" />
      <span className="md:hidden lg:inline">{item.label}</span>
    </TransitionLink>
  ));

  return (
    <header className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 no-print">
      <div className="flex h-16 items-center gap-4 px-4 sm:px-6">
        <TransitionLink href="/dashboard" className="flex items-center gap-2 transition-opacity hover:opacity-80">
          <FileCode2 className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-bold font-headline text-primary hidden sm:inline">SIGAO</h1>
        </TransitionLink>

        {/* Main Navigation */}
        {currentNavItems.length > 0 && (
          <nav className="hidden md:flex items-center ml-8 overflow-x-auto">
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
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Navigation Menu */}
      {isMobileMenuOpen && currentNavItems.length > 0 && (
        <nav className="md:hidden border-t bg-muted/30 px-4 py-2">
          <div className="flex flex-col space-y-1">
            {currentNavItems.map(item => (
              <TransitionLink
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-3 text-base font-medium text-muted-foreground transition-colors hover:text-primary",
                  (pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))) && "bg-card text-primary shadow-sm"
                )}
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </TransitionLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
