'use client';

import { Button } from '@/components/ui/button';
import { CE_FULL_NAME } from '@/lib/organization';
import { actionDateDisabled } from '@/lib/action-date';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { CreditCard, Repeat, AlertTriangle, CalendarIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Project } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

interface LiquidationActionsProps {
  project: Project;
  handleInitiatePayment: (actionDate: Date) => void;
  handleResubmitToSor: (actionDate: Date) => void;
}

export function LiquidationActions({ project, handleInitiatePayment, handleResubmitToSor }: LiquidationActionsProps) {
  const [actionDate, setActionDate] = useState<Date | undefined>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const isRejected = project.payment?.status === 'Rejeté par SOR' || project.payment?.status === 'Rejeté par TP';

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Find the most recent CE comment from history
  const recentCeComment = useMemo(() => {
    // Look for the most recent CE validation with details
    const ceEvents = project.history
      .filter(h => h.action.includes('DAO_VALIDATED_CE') && h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  const handleDialogOpen = (open: boolean) => {
    if (!open) {
      setIsDatePickerOpen(false);
      return;
    }
    const today = new Date();
    const defaultDate = today;
    setActionDate(defaultDate);
  };

  if (project.execution?.invoice?.isCertified && project.payment?.status === 'À traiter') {
    return (
      <div className="w-full space-y-4">
        {/* {recentCeComment && (
          <Alert variant="default" className="border-l-4 border-l-blue-500">
            <AlertTitle>Commentaire du {CE_FULL_NAME}</AlertTitle>
            <AlertDescription>
              <p className="font-medium">{recentCeComment.userName} ({recentCeComment.role})</p>
              <p className="mt-2 italic">"{recentCeComment.details}"</p>
              <p className="text-xs mt-2 text-muted-foreground">
                Posté le {formatDateTime(recentCeComment.timestamp, 'd MMMM yyyy')}
              </p>
            </AlertDescription>
          </Alert>
        )} */}

        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <CreditCard className="mr-2" />
              Initier le Dossier de Paiement
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Initier le paiement ?</DialogTitle>
              <DialogDescription>
                Le dossier de paiement sera transmis au Service Ordonnateur pour examen et validation. Assurez-vous que
                tous les documents sont en règle.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4">
              <Label>Date de l'action</Label>
              <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant={'outline'}
                    className={cn('w-full justify-start text-left font-normal', !actionDate && 'text-muted-foreground')}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    disabled={actionDateDisabled(lastActionDate)}
                    mode="single"
                    selected={actionDate}
                    onSelect={d => {
                      setActionDate(d);
                      setIsDatePickerOpen(false);
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button onClick={() => handleInitiatePayment(actionDate!)} disabled={!actionDate}>
                  Confirmer
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (isRejected) {
    return (
      <div className="w-full space-y-4">
        {/* {recentCeComment && (
          <Alert variant="default" className="border-l-4 border-l-blue-500">
            <AlertTitle>Commentaire du {CE_FULL_NAME}</AlertTitle>
            <AlertDescription>
              <p className="font-medium">{recentCeComment.userName} ({recentCeComment.role})</p>
              <p className="mt-2 italic">"{recentCeComment.details}"</p>
              <p className="text-xs mt-2 text-muted-foreground">
                Posté le {formatDateTime(recentCeComment.timestamp, 'd MMMM yyyy')}
              </p>
            </AlertDescription>
          </Alert>
        )} */}

        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Dossier de Paiement Rejeté</AlertTitle>
          <AlertDescription>
            Le dossier a été rejeté. Le ST doit apporter les corrections nécessaires avant que vous ne puissiez le
            resoumettre.
          </AlertDescription>
        </Alert>
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button disabled={!project.payment?.correctionsSubmitted}>
              <Repeat className="mr-2" />
              Resoumettre le Dossier au SOR
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Resoumettre le dossier ?</DialogTitle>
              <DialogDescription>
                Le dossier de paiement corrigé sera à nouveau envoyé au Service Ordonnateur. Assurez-vous que les
                modifications demandées par le ST ont été effectuées.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-4">
              <Label>Date de l'action</Label>
              <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant={'outline'}
                    className={cn('w-full justify-start text-left font-normal', !actionDate && 'text-muted-foreground')}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    disabled={actionDateDisabled(lastActionDate)}
                    mode="single"
                    selected={actionDate}
                    onSelect={d => {
                      setActionDate(d);
                      setIsDatePickerOpen(false);
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Annuler</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button onClick={() => handleResubmitToSor(actionDate!)} disabled={!actionDate}>
                  Resoumettre
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return null;
}
