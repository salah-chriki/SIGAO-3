import type { Metadata } from 'next';
import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPage } from '@/components/layout/status-page';

export const metadata: Metadata = { title: 'Page introuvable · SIGAO' };

// An unknown address used to show the framework's English "404 – This page could not be found", with no way back.
export default function NotFound() {
  return (
    <StatusPage
      icon={FileQuestion}
      title="Page introuvable"
      description="Cette adresse ne correspond à aucune page de SIGAO. Le lien est peut-être incomplet, ou la page a été déplacée."
    >
      <Button asChild className="w-full">
        {/* "/" sends a signed-in user to the dashboard and anyone else to the sign-in page */}
        <Link href="/">Aller à l’accueil</Link>
      </Button>
    </StatusPage>
  );
}
