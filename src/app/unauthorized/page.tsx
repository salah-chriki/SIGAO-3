'use client';

import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPage } from '@/components/layout/status-page';
import { useAuthStore } from '@/stores/auth-store';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { getRoleFullName } from '@/lib/role-labels';

export default function UnauthorizedPage() {
  const user = useAuthStore(state => state.user);
  useDocumentTitle('Accès non autorisé');
  // FunctionalAdmin has no dashboard (it redirects to the users list)
  const home =
    user?.role === 'FunctionalAdmin'
      ? { href: '/users', label: 'Retourner aux utilisateurs' }
      : { href: '/dashboard', label: 'Retourner au tableau de bord' };

  return (
    <StatusPage
      icon={ShieldAlert}
      tone="danger"
      title="Accès non autorisé"
      description={
        <>
          Votre compte{user ? ` (${getRoleFullName(user.role)})` : ''} ne donne pas accès à cette page. Si vous pensez
          en avoir besoin, demandez l’accès à votre administrateur.
        </>
      }
    >
      <Button asChild className="w-full">
        <Link href={home.href}>
          <ArrowLeft aria-hidden="true" />
          {home.label}
        </Link>
      </Button>
    </StatusPage>
  );
}
