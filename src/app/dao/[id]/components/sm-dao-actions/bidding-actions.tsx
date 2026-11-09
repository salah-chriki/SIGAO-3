'use client';

import { useMemo } from 'react';
import { FileClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionDialogWithDate } from '@/components/shared/action-dialog-with-date';
import type { Project, User } from '@/lib/types';

interface BiddingActionsProps {
  project: Project;
  user: User;
  /** Resolve to false when the call was not closed: the dialog then stays open. */
  handleEndBidding: (actionDate: Date) => unknown;
}

export function BiddingActions({ project, handleEndBidding }: BiddingActionsProps) {
  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  return (
    <div className="space-y-4">
      <h4 className="font-semibold">Gestion de l’appel d’offres</h4>
      <div className="flex flex-wrap items-start gap-4">
        <ActionDialogWithDate
          triggerButton={
            <Button>
              <FileClock className="mr-2 h-4 w-4" />
              Clôturer et passer à l’attribution
            </Button>
          }
          title="Clôturer l’appel d’offres ?"
          description="La période de soumission prend fin : plus aucune offre ne pourra être reçue. Le dossier passe à l’étape « Attribution »."
          onConfirm={date => handleEndBidding(date)}
          lastActionDate={lastActionDate}
          confirmButtonText="Clôturer"
        />
      </div>
      <p className="text-sm text-muted-foreground">Mettez fin à la période de soumission pour évaluer les offres.</p>
    </div>
  );
}
