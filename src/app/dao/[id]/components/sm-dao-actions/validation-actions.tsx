'use client';

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Send, X, CalendarIcon, AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Project, User } from "@/lib/types";
import { useState, useMemo } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";

interface ValidationActionsProps {
  project: Project;
  handleSendToCE: (actionDate: Date, reference?: string) => void;
  handleReturnToST: (actionDate: Date, comments: string, reference?: string) => void;
}

export function ValidationActions({ project, handleSendToCE, handleReturnToST }: ValidationActionsProps) {
  const { allUsers } = useAuthStore();
  const [comments, setComments] = useState('');
  const [actionDate, setActionDate] = useState<Date>();
  const [isSendDatePickerOpen, setIsSendDatePickerOpen] = useState(false);
  const [isReturnDatePickerOpen, setIsReturnDatePickerOpen] = useState(false);
  const [daoReference, setDaoReference] = useState('');
  
  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
        .map(h => new Date(h.actionDate ?? h.timestamp))
        .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  // Find the most recent CE comment from history
  const recentCeComment = useMemo(() => {
    // Look for the most recent CE validation or revision request with details
    const ceEvents = project.history
      .filter(h => 
        (h.action.includes('DAO_VALIDATED_CE') || h.action.includes('DAO_REVISION_REQUEST_CE')) && 
        h.details
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    
    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  const handleDialogOpen = (open: boolean) => {
      if (!open) {
        setComments(''); // Reset comments when dialog closes
        setDaoReference(''); // Reset reference when dialog closes
        return;
      }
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
      
      {project.dao.revisions && project.dao.revisions.length > 0 && (() => {
        // Find the latest CE revision
        const ceRevisions = project.dao.revisions.filter(r => r.from === 'CE');
        if (ceRevisions.length > 0) {
          // Get the most recent CE revision (last in the array since they're added chronologically)
          const latestCeRevision = ceRevisions[ceRevisions.length - 1];
          return (
            <Alert variant="destructive" className="border-l-4 border-l-destructive">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                <div>
                  <AlertTitle className="font-bold">Corrections requises par la CE</AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 space-y-3">
                      <blockquote className="border-l-2 border-l-muted-foreground/20 pl-4 italic">
                        "{latestCeRevision.comment}"
                      </blockquote>
                      <div className="text-xs space-y-1">
                        <p className="font-medium">
                          {latestCeRevision.userId ? (() => {
                            const user: User | undefined = allUsers.find(u => u.id === latestCeRevision.userId);
                            return user ? `${user.fullName} (${user.role})` : 'Membre de la CE';
                          })() : 'Membre de la CE'} • {format(new Date(latestCeRevision.date), 'd MMMM yyyy', { locale: fr })}
                        </p>
                        <p className="text-muted-foreground">
                          Veuillez corriger le DAO en le retournant au ST, ou le transmettre à nouveau à la CE si les remarques sont résolues.
                        </p>
                      </div>
                    </div>
                  </AlertDescription>
                </div>
              </div>
            </Alert>
          );
        }
        return null;
      })()}
      <div className="flex flex-wrap gap-4 items-center">
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild>
                <Button><Send className="mr-2 h-4 w-4" />Transmettre à la CE pour Validation</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Transmettre à la CE ?</DialogTitle>
                    <DialogDescription>
                        Le DAO sera envoyé à la Commission d'Évaluation pour approbation finale avant l'appel d'offres. Assurez-vous que toutes les corrections du ST ont été intégrées.
                    </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    {!project.dao.reference && (
                      <div className="space-y-2">
                        <Label htmlFor="dao-reference">Référence du DAO</Label>
                        <Input
                          id="dao-reference"
                          value={daoReference}
                          onChange={(e) => setDaoReference(e.target.value)}
                          placeholder="Ex: DAO-001-DIR-2025"
                          aria-describedby="reference-help"
                        />
                        <p id="reference-help" className="text-xs text-muted-foreground">
                          Laisser vide pour génération automatique (format: DAO-XXX-DIR-YYYY)
                        </p>
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>Date de l'action</Label>
                      <Popover open={isSendDatePickerOpen} onOpenChange={setIsSendDatePickerOpen}>
                          <PopoverTrigger asChild>
                              <Button 
                                variant={"outline"} 
                                className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}
                                aria-label="Sélectionner une date"
                              >
                                  <CalendarIcon className="mr-2 h-4 w-4" />
                                  {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                              </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                              <Calendar 
                                mode="single" 
                                selected={actionDate} 
                                onSelect={(d) => {setActionDate(d); setIsSendDatePickerOpen(false);}} 
                                initialFocus 
                                disabled={{ before: lastActionDate }} 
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
                        onClick={() => handleSendToCE(actionDate!, daoReference || undefined)} 
                        disabled={!actionDate || (daoReference.trim() !== '' && !/^DAO-\d{3}-[A-Z]{3}-\d{4}$/.test(daoReference.trim()))}
                        aria-label="Confirmer et transmettre le DAO à la Commission d'Évaluation"
                      >
                        Confirmer et Transmettre
                      </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline"><X className="mr-2 h-4 w-4" />Retourner au ST pour Corrections</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Retourner pour Corrections</DialogTitle>
              <DialogDescription>Veuillez spécifier les raisons du retour.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="rejection-comments">Commentaires</Label>
                <Textarea 
                  id="rejection-comments" 
                  value={comments} 
                  onChange={(e) => setComments(e.target.value)} 
                  placeholder="Les spécifications techniques manquent de clarté..."
                  aria-describedby="comments-help"
                />
                <p id="comments-help" className="text-xs text-muted-foreground">
                  Veuillez détailler les corrections nécessaires (obligatoire)
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="action-date">Date d'action</Label>
                <Popover open={isReturnDatePickerOpen} onOpenChange={setIsReturnDatePickerOpen}>
                    <PopoverTrigger asChild>
                        <Button 
                          variant={"outline"} 
                          className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}
                          aria-label="Sélectionner une date"
                        >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                        <Calendar 
                          mode="single" 
                          selected={actionDate} 
                          onSelect={(d) => {setActionDate(d); setIsReturnDatePickerOpen(false);}} 
                          initialFocus 
                          disabled={{ before: lastActionDate }} 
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
                  type="button" 
                  variant="destructive" 
                  disabled={!comments.trim() || !actionDate}
                  onClick={() => handleReturnToST(actionDate!, comments)}
                  aria-label="Confirmer le retour du DAO au Service Technique pour corrections"
                >
                  Confirmer le Retour
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
