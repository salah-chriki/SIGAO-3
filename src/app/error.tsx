'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPage } from '@/components/layout/status-page';
import { logger } from '@/lib/logger';

// A page that fails while rendering used to leave a blank screen. This keeps the user in SIGAO with a retry and a
// way back; what they typed in forms is kept by the local drafts.
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // The digest is the id Next.js logs on the server for the same failure: shown to the user, logged here
    logger.error('Page render failed', { digest: error.digest, path: window.location.pathname }, error);
    document.title = 'Erreur · SIGAO';
  }, [error]);

  return (
    <StatusPage
      icon={TriangleAlert}
      tone="danger"
      title="Cette page n’a pas pu s’afficher"
      description={
        <>
          Une erreur inattendue est survenue. Réessayez ; si le problème persiste, contactez l’administrateur
          {error.digest ? (
            <>
              {' '}
              en lui communiquant le code <span className="font-mono text-foreground">{error.digest}</span>
            </>
          ) : null}
          .
        </>
      }
    >
      <Button className="w-full" onClick={reset}>
        <RefreshCw aria-hidden="true" />
        Réessayer
      </Button>
      <Button asChild variant="outline" className="w-full">
        <Link href="/dashboard">Retourner au tableau de bord</Link>
      </Button>
    </StatusPage>
  );
}
