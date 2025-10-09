
'use client';

import { Button } from "@/components/ui/button";
import { Send, FileSignature, Megaphone, CalendarIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Project } from "@/lib/types";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface PublicationActionsProps {
  project: Project;
  handleTransmitToCommission: (actionDate: Date) => void;
  handleSignDao: (actionDate: Date) => void;
  handlePublishTender: (actionDate: Date) => void;
}

export function PublicationActions({ project, handleTransmitToCommission, handleSignDao, handlePublishTender }: PublicationActionsProps) {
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
      if (!open) return;
      const today = new Date();
      const defaultDate = lastActionDate > today ? lastActionDate : today;
      setActionDate(defaultDate);
  };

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
      
      <h4 className="font-semibold">Publication de l'Appel d'Offres</h4>
      <Alert>
        <Megaphone className="h-4 w-4" />
        <AlertTitle>Prêt pour Publication</AlertTitle>
        <AlertDescription>
          {!project.dao.commissionTransmission
            ? "Le DAO a été validé. Transmettez-le à la commission d'appel d'offres."
            : !project.dao.daoSigned
              ? "DAO transmis. Veuillez maintenant signer le dossier."
              : "DAO signé. Vous pouvez maintenant publier l'appel d'offres."
          }
        </AlertDescription>
      </Alert>

      {!project.dao.commissionTransmission && (
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild><Button><Send className="mr-2 h-4 w-4" />Transmettre à la commission</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>Confirmer la transmission ?</DialogTitle><DialogDescription>Cette action enregistrera la transmission du DAO à la commission d'appel d'offres.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handleTransmitToCommission(actionDate!)} disabled={!actionDate}>Confirmer</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}

      {project.dao.commissionTransmission && !project.dao.daoSigned && (
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild><Button><FileSignature className="mr-2 h-4 w-4" />Signer le DAO</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>Confirmer la signature ?</DialogTitle><DialogDescription>Cette action enregistrera votre signature sur le Dossier d'Appel d'Offres.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handleSignDao(actionDate!)} disabled={!actionDate}>Confirmer la Signature</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}

      {project.dao.commissionTransmission && project.dao.daoSigned && (
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild><Button variant="success"><Megaphone className="mr-2 h-4 w-4" />Publier l'Appel d'Offres</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>Confirmer la publication ?</DialogTitle><DialogDescription>Cette action publiera l'appel d'offres. Le projet passera à l'étape "Appel d'Offres" et deviendra public. Cette action est irréversible.</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => handlePublishTender(actionDate!)} variant="success" disabled={!actionDate}>Confirmer et Publier</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
