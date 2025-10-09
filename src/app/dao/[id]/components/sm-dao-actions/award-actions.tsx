
'use client';

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Trophy, X, CalendarIcon } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import type { Project } from "@/lib/types";
import { useState, useMemo } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface AwardActionsProps {
  project: Project;
  selectedBidId: string | null;
  setSelectedBidId: (id: string | null) => void;
  handleDeclareUnsuccessful: (actionDate: Date) => void;
  handleConfirmAward: (actionDate: Date) => void;
}

export function AwardActions({ project, selectedBidId, setSelectedBidId, handleDeclareUnsuccessful, handleConfirmAward }: AwardActionsProps) {
  const [actionDate, setActionDate] = useState<Date>();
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
      if (!open) return;
      const today = new Date();
      const defaultDate = lastActionDate > today ? lastActionDate : today;
      setActionDate(defaultDate);
  };
  
  const handleAwardDialogOpen = (open: boolean) => {
      if (!open) {
          setSelectedBidId(null);
      } else {
        const today = new Date();
        const defaultDate = lastActionDate > today ? lastActionDate : today;
        setActionDate(defaultDate);
      }
  };

  if (!project.bids || project.bids.length === 0) {
    return (
      <div className="space-y-4">
        {/* {recentCeComment && (
          <Alert variant="default" className="border-l-4 border-l-blue-500">
            <AlertTitle>Commentaire de la Commission d'Évaluation</AlertTitle>
            <AlertDescription>
              <p className="font-medium">{recentCeComment.userName} ({recentCeComment.role})</p>
              <p className="mt-2 italic">"{recentCeComment.details}"</p>
              <p className="text-xs mt-2 text-muted-foreground">
                Posté le {format(new Date(recentCeComment.timestamp), 'd MMMM yyyy', { locale: fr })}
              </p>
            </AlertDescription>
          </Alert>
        )} */}
        
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Aucune Soumission Reçue</AlertTitle>
          <AlertDescription>
            Aucun prestataire n'a soumis d'offre pour ce projet. Vous pouvez déclarer l'appel d'offres infructueux, ce qui retournera le projet à l'étape "Elaboration".
          </AlertDescription>
        </Alert>
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild><Button variant="destructive"><X className="mr-2 h-4 w-4" />Déclarer Infructueux</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>Déclarer l'appel d'offres infructueux ?</DialogTitle><DialogDescription>Cette action est irréversible. Le projet sera retourné à l'étape "Elaboration" et devra être soumis à nouveau pour validation.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handleDeclareUnsuccessful(actionDate!)} className="bg-destructive hover:bg-destructive/90" disabled={!actionDate}>Confirmer</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <Dialog onOpenChange={handleAwardDialogOpen}>
      <DialogTrigger asChild>
        <Button><Trophy className="mr-2 h-4 w-4" />Attribuer le Marché</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Attribuer le Marché</DialogTitle>
          <DialogDescription>
            Sélectionnez le prestataire attributaire parmi les soumissionnaires. Si aucun n'est retenu, vous pouvez déclarer l'appel d'offres infructueux.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-2">
          <Label>Soumissionnaires</Label>
          <RadioGroup onValueChange={setSelectedBidId} value={selectedBidId || ''} className="space-y-2">
            {project.bids.map(bid => (
              <div key={bid.id} className="flex items-center space-x-3 p-3 border rounded-md has-[:checked]:bg-primary/10 has-[:checked]:border-primary">
                <RadioGroupItem value={bid.id ?? ''} id={bid.id ?? ''} />
                <Label htmlFor={bid.id} className="cursor-pointer font-normal w-full">{bid.companyName}</Label>
              </div>
            ))}
          </RadioGroup>
        </div>
        <DialogFooter className="flex-col sm:flex-row sm:justify-between gap-2">
          <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive"><X className="mr-2 h-4 w-4" /> Déclarer Infructueux</Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>Déclarer l'appel d'offres infructueux ?</DialogTitle><DialogDescription>Cette action est irréversible. Le projet sera retourné à l'étape "Elaboration" et devra être soumis à nouveau pour validation.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handleDeclareUnsuccessful(actionDate!)} className="bg-destructive hover:bg-destructive/90" disabled={!actionDate}>Confirmer</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
          </Dialog>

          <div className="flex gap-2 justify-end">
            <Dialog onOpenChange={handleAwardDialogOpen}>
              <DialogTrigger asChild>
                <Button disabled={!selectedBidId}><Trophy className="mr-2 h-4 w-4" /> Confirmer l'Attribution</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Attribuer le marché ?</DialogTitle><DialogDescription>Le marché sera attribué au prestataire sélectionné. Les autres soumissionnaires seront informés. Cette action est irréversible.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handleConfirmAward(actionDate!)} disabled={!actionDate}>Confirmer</Button></DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
