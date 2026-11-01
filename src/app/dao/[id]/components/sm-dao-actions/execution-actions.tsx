'use client';

import { Button } from '@/components/ui/button';
import { CE_FULL_NAME } from '@/lib/organization';
import { actionDateDisabled } from '@/lib/action-date';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
  DialogTrigger,
  DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Play, Pause, AlertTriangle, CalendarIcon } from 'lucide-react';
import type { Project } from '@/lib/types';
import { useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { Alert } from '@/components/ui/alert';

interface ExecutionActionsProps {
  project: Project;
  comments: string;
  setComments: (comments: string) => void;
  handleStopOrder: (reason: string, actionDate: Date) => void;
  handleResumeOrder: (actionDate: Date) => void;
  handleMiseEnDemeure: (reason: string, actionDate: Date) => void;
}

export function ExecutionActions({
  project,
  comments,
  setComments,
  handleStopOrder,
  handleResumeOrder,
  handleMiseEnDemeure,
}: ExecutionActionsProps) {
  const [actionDate, setActionDate] = useState<Date | undefined>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);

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
      setComments('');
    } else {
      const today = new Date();
      const defaultDate = today;
      setActionDate(defaultDate);
    }
  };

  const suspensionRequested = project.execution?.stopOrder?.requestedBy && !project.execution?.stopOrder?.date;

  return (
    <div className="flex flex-col gap-4">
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

      {suspensionRequested && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive">
                <Pause className="mr-2" />
                Émettre un Ordre d'Arrêt
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Suspendre l'Exécution</DialogTitle>
                <DialogDescription>
                  Un ordre d'arrêt sera transmis au prestataire. L'exécution sera officiellement suspendue.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div>
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant={'outline'}
                        className={cn(
                          'w-full justify-start text-left font-normal',
                          !actionDate && 'text-muted-foreground'
                        )}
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
                          if (d) setActionDate(d);
                          setIsDatePickerOpen(false);
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Annuler</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button
                    variant="destructive"
                    disabled={!actionDate}
                    onClick={() => handleStopOrder('Suite à la demande du ST', actionDate!)}
                  >
                    Confirmer la Suspension
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </Alert>
      )}
      <div className="flex flex-wrap gap-4">
        {project.execution?.status === 'Suspendu' && (
          <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="success">
                <Play className="mr-2" />
                Reprendre l'Exécution
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Reprendre l'exécution ?</DialogTitle>
                <DialogDescription>
                  Un ordre de reprise sera transmis au prestataire. Le statut du projet redeviendra "En cours".
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-4">
                <Label>Date de l'action</Label>
                <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant={'outline'}
                      className={cn(
                        'w-full justify-start text-left font-normal',
                        !actionDate && 'text-muted-foreground'
                      )}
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
                        if (d) setActionDate(d);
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
                  <Button onClick={() => handleResumeOrder(actionDate!)} disabled={!actionDate}>
                    Confirmer
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        {(project.execution?.status === 'Réception avec réserves' ||
          project.execution?.status === 'Réception non validée') && (
          <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive">
                <AlertTriangle className="mr-2" />
                Élaborer une Mise en Demeure
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Mettre en Demeure le Prestataire</DialogTitle>
                <DialogDescription>
                  Cette action est une mesure formelle et sérieuse. Un avis sera envoyé au prestataire.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div>
                  <Label htmlFor="med-reason">Motif de la mise en demeure</Label>
                  <Textarea
                    id="med-reason"
                    value={comments}
                    onChange={e => setComments(e.target.value)}
                    placeholder="Le prestataire n'a pas satisfait aux remarques de la réception provisoire..."
                  />
                </div>
                <div>
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant={'outline'}
                        className={cn(
                          'w-full justify-start text-left font-normal',
                          !actionDate && 'text-muted-foreground'
                        )}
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
                          if (d) setActionDate(d);
                          setIsDatePickerOpen(false);
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Annuler</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button
                    variant="destructive"
                    disabled={!comments || !actionDate}
                    onClick={() => handleMiseEnDemeure(comments, actionDate!)}
                    className="bg-destructive hover:bg-destructive/90"
                  >
                    Envoyer
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
