'use client';

import { Button } from '@/components/ui/button';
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
import { Trophy, X, CalendarIcon } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertTriangle } from 'lucide-react';
import type { Project, Lot } from '@/lib/types';
import { useState, useMemo } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface AwardActionsProps {
  project: Project;
  selectedBidId: string | null;
  setSelectedBidId: (id: string | null) => void;
  handleDeclareUnsuccessful: (actionDate: Date) => void;
  handleConfirmAward: (actionDate: Date, awardedBidsByLot: Record<string, string>) => void;
}

export function AwardActions({
  project,
  selectedBidId,
  setSelectedBidId,
  handleDeclareUnsuccessful,
  handleConfirmAward,
}: AwardActionsProps) {
  const [actionDate, setActionDate] = useState<Date>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  // Track selected bid for each lot: { lotId: bidId }
  const [awardedBidsByLot, setAwardedBidsByLot] = useState<Record<string, string>>({});

  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
      .map(h => new Date(h.actionDate ?? h.timestamp))
      .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const handleDialogOpen = (open: boolean) => {
    if (!open) return;
    const today = new Date();
    const defaultDate = lastActionDate > today ? lastActionDate : today;
    setActionDate(defaultDate);
  };

  const handleAwardDialogOpen = (open: boolean) => {
    if (!open) {
      setSelectedBidId(null);
      setAwardedBidsByLot({});
    } else {
      const today = new Date();
      const defaultDate = lastActionDate > today ? lastActionDate : today;
      setActionDate(defaultDate);
    }
  };

  // Get lots that have bids
  const lotsWithBids = project.dao?.lots?.filter(lot => lot.bids && lot.bids.length > 0) || [];

  // Check if all lots with bids have a selected winner
  const allLotsAwarded = lotsWithBids.length > 0 && lotsWithBids.every(lot => awardedBidsByLot[lot.id!]);

  // Handle bid selection for a specific lot
  const handleBidSelection = (lotId: string, bidId: string) => {
    setAwardedBidsByLot(prev => ({
      ...prev,
      [lotId]: bidId,
    }));
  };

  if (lotsWithBids.length === 0) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Aucune Soumission Reçue</AlertTitle>
          <AlertDescription>
            Aucun prestataire n'a soumis d'offre pour ce projet. Vous pouvez déclarer l'appel d'offres infructueux, ce
            qui retournera le projet à l'étape "Elaboration".
          </AlertDescription>
        </Alert>
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive">
              <X className="mr-2 h-4 w-4" />
              Déclarer Infructueux
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Déclarer l'appel d'offres infructueux ?</DialogTitle>
              <DialogDescription>
                Cette action est irréversible. Le projet sera retourné à l'étape "Elaboration" et devra être soumis à
                nouveau pour validation.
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
                <Button
                  onClick={() => handleDeclareUnsuccessful(actionDate!)}
                  className="bg-destructive hover:bg-destructive/90"
                  disabled={!actionDate}
                >
                  Confirmer
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <Dialog onOpenChange={handleAwardDialogOpen}>
      <DialogTrigger asChild>
        <Button>
          <Trophy className="mr-2 h-4 w-4" />
          Attribuer le Marché
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Attribuer le Marché par Lot</DialogTitle>
          <DialogDescription>
            Sélectionnez le prestataire attributaire pour chaque lot. Si aucun n'est retenu, vous pouvez déclarer
            l'appel d'offres infructueux.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-4">
          {lotsWithBids.map(lot => (
            <Card key={lot.id} className={cn(awardedBidsByLot[lot.id!] && 'border-primary')}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center justify-between">
                  <span>{lot.title}</span>
                  <Badge variant="outline">{lot.estimatedBudget?.toLocaleString('fr-FR')} MAD</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <RadioGroup
                  onValueChange={bidId => handleBidSelection(lot.id!, bidId)}
                  value={awardedBidsByLot[lot.id!] || ''}
                  className="space-y-2"
                >
                  {lot.bids?.map(bid => (
                    <div
                      key={bid.id}
                      className="flex items-center justify-between space-x-3 p-3 border rounded-md has-[:checked]:bg-primary/10 has-[:checked]:border-primary"
                    >
                      <div className="flex items-center space-x-3">
                        <RadioGroupItem value={bid.id ?? ''} id={`${lot.id}-${bid.id}`} />
                        <Label htmlFor={`${lot.id}-${bid.id}`} className="cursor-pointer font-normal">
                          {bid.companyName}
                        </Label>
                      </div>
                      <div className="text-sm text-muted-foreground">{bid.amount?.toLocaleString('fr-FR')} MAD</div>
                    </div>
                  ))}
                </RadioGroup>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="space-y-2 py-2">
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

        <DialogFooter className="flex-col sm:flex-row sm:justify-between gap-2">
          <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive">
                <X className="mr-2 h-4 w-4" /> Déclarer Infructueux
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Déclarer l'appel d'offres infructueux ?</DialogTitle>
                <DialogDescription>
                  Cette action est irréversible. Le projet sera retourné à l'étape "Elaboration" et devra être soumis à
                  nouveau pour validation.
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
                  <Button
                    onClick={() => handleDeclareUnsuccessful(actionDate!)}
                    className="bg-destructive hover:bg-destructive/90"
                    disabled={!actionDate}
                  >
                    Confirmer
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <div className="flex gap-2 justify-end">
            <DialogClose asChild>
              <Button variant="outline">Annuler</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button
                onClick={() => handleConfirmAward(actionDate!, awardedBidsByLot)}
                disabled={!actionDate || !allLotsAwarded}
              >
                <Trophy className="mr-2 h-4 w-4" /> Confirmer l'Attribution
              </Button>
            </DialogClose>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
