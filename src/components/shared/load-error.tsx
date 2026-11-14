'use client';

import { AlertTriangle, RotateCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/**
 * A list that could not be loaded. Shown instead of an empty list, which would wrongly say there is nothing to do.
 */
export function LoadError({
  title = 'Les dossiers n’ont pas pu être chargés',
  description = 'Vérifiez votre connexion puis réessayez. Si le problème persiste, contactez l’administrateur.',
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span>{description}</span>
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="shrink-0">
          <RotateCw aria-hidden="true" />
          Réessayer
        </Button>
      </AlertDescription>
    </Alert>
  );
}
