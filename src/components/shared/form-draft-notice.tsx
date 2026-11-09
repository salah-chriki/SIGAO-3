'use client';

import { format } from 'date-fns';
import { History } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { FormDraft } from '@/hooks/use-form-draft';

const when = (ms: number) => format(new Date(ms), "dd/MM/yyyy 'à' HH:mm");

/**
 * "A draft was found": restore or ignore it. Shown above a form whose useFormDraft found a saved draft.
 * `onRestore` receives the saved values; the form puts them back into its own state.
 */
export function DraftRestoreBanner<T>({
  draft,
  onRestore,
  hasFiles = false,
}: {
  draft: FormDraft<T>;
  onRestore: (value: T) => void;
  /** The form has file inputs: say they are not part of the draft. */
  hasFiles?: boolean;
}) {
  if (!draft.pending) return null;
  return (
    <Alert role="status" className="border-primary-border bg-primary-subtle">
      <History className="h-4 w-4" aria-hidden="true" />
      <AlertTitle>Brouillon non envoyé retrouvé</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Votre saisie du {when(draft.pending.savedAt)} a été conservée sur cet appareil.
          {hasFiles && ' Les fichiers joints ne sont pas conservés : il faudra les ajouter à nouveau.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              const value = draft.restore();
              if (value !== undefined) onRestore(value);
            }}
          >
            Restaurer le brouillon
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={draft.discard}>
            Ignorer et repartir de zéro
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

/** "Brouillon enregistré sur cet appareil à 14:32", next to the form's buttons. Polite live region. */
export function DraftSavedStatus({ savedAt }: { savedAt: number | null }) {
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {savedAt ? `Brouillon enregistré sur cet appareil à ${format(new Date(savedAt), 'HH:mm')}` : ''}
    </p>
  );
}
