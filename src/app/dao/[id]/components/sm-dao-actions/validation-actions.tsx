import { useEffect, useMemo, useState } from 'react';
import { CE_FULL_NAME } from '@/lib/organization';
import { actionDateDisabled } from '@/lib/action-date';
import { useReferenceCheck, referenceCheckMessage } from '@/hooks/use-reference-check';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { CalendarIcon, Send, X } from 'lucide-react';
import { Project } from '@/models/project';
import { useAuthStore } from '@/stores/auth-store';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
interface ValidationActionsProps {
  project: Project;
  handleSendToCE: (actionDate: Date, reference?: string) => void;
  handleReturnToST: (actionDate: Date, comments: string) => void;
}

export function ValidationActions({ project, handleSendToCE, handleReturnToST }: ValidationActionsProps) {
  const { user, allUsers } = useAuthStore();
  const [comments, setComments] = useState('');
  const [actionDate, setActionDate] = useState<Date>();
  const [isSendDatePickerOpen, setIsSendDatePickerOpen] = useState(false);
  const [isReturnDatePickerOpen, setIsReturnDatePickerOpen] = useState(false);
  const [daoReference, setDaoReference] = useState('');
  const daoReferenceCheck = useReferenceCheck('dao', daoReference, project.id);
  const daoReferenceMessage = referenceCheckMessage(daoReferenceCheck, 'dao');
  const [viewedComments, setViewedComments] = useState<Set<string>>(new Set());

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
      .filter(h => (h.action.includes('DAO_VALIDATED_CE') || h.action.includes('DAO_REVISION_REQUEST_CE')) && h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return ceEvents.length > 0 ? ceEvents[0] : null;
  }, [project.history]);

  // Check if there are CE revisions
  const hasCeRevisions = useMemo(() => {
    if (!project.dao.revisions) return false;
    return project.dao.revisions.some(r => r.from === 'CE');
  }, [project.dao.revisions]);

  // Find the most recent comment (history details) from any user-required action
  // Only show if there are no CE revisions
  const lastUserRequiredActionComment = useMemo(() => {
    // If there are CE revisions, don't show previous action comments
    if (hasCeRevisions) return null;

    // Filter for events with details (comments)
    const eventsWithDetails = project.history
      .filter(h => h.details)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Return the most recent one that hasn't been viewed
    for (const event of eventsWithDetails) {
      if (!viewedComments.has(event.id!)) {
        return event;
      }
    }

    // If all have been viewed, return the most recent one
    return eventsWithDetails.length > 0 ? eventsWithDetails[0] : null;
  }, [project.history, viewedComments, hasCeRevisions]);

  const markCommentAsViewed = (comment: any) => {
    if (comment && comment.id) {
      setViewedComments(prev => new Set(prev).add(comment.id));
    }
  };

  const handleDialogOpen = (open: boolean) => {
    if (!open) {
      setComments(''); // Reset comments when dialog closes
      setDaoReference(''); // Reset reference when dialog closes
      return;
    }
    const today = new Date();
    setActionDate(today);
  };

  // Mark the last user required action comment as viewed when it's displayed
  useEffect(() => {
    if (
      lastUserRequiredActionComment &&
      lastUserRequiredActionComment.id &&
      !viewedComments.has(lastUserRequiredActionComment.id)
    ) {
      markCommentAsViewed(lastUserRequiredActionComment);
    }
  }, [lastUserRequiredActionComment, viewedComments]);

  // Remove the automatic marking of revisions as treated when displayed
  // This will be handled in the action handlers instead

  return (
    <div className="space-y-4">
      {/* {lastUserRequiredActionComment && (
        <Alert variant="default" className="border-l-4 border-l-info">
          <AlertTitle>Commentaire de l'action précédente</AlertTitle>
          <AlertDescription>
            <p className="font-medium">{lastUserRequiredActionComment.userName} ({lastUserRequiredActionComment.role})</p>
            <p className="mt-2 italic">"{lastUserRequiredActionComment.details}"</p>
            <p className="text-xs mt-2 text-muted-foreground">
              Posté le {formatDateTime(lastUserRequiredActionComment.timestamp, 'd MMMM yyyy')}
            </p>
          </AlertDescription>
        </Alert>
      )} */}

      {/* {project.dao.revisions && project.dao.revisions.length > 0 && (() => {
        // Find the latest CE revision that is not yet treated
        const ceRevisions = project.dao.revisions;        
        if (ceRevisions.length > 0) {
          // Get the most recent CE revision (last in the array since they're added chronologically)
          const latestCeRevision = ceRevisions[ceRevisions.length - 1];
          
          // Get user information if userId exists
          const revisionUser = latestCeRevision.userId 
            ? allUsers.find(u => u.id === latestCeRevision.userId)
            : null;
          
          // Format the date safely
          const revisionDate = latestCeRevision.date 
            ? formatDateTime(latestCeRevision.date, 'd MMMM yyyy')
            : formatDateTime(new Date(), 'd MMMM yyyy');
          
          return (
            <>
            {latestCeRevision !== null && latestCeRevision.treated === false && project.stage===PROJECT_STAGES.VALIDATION_SM && (
            <Alert variant="destructive" className="border-l-4 border-l-destructive" role="alert" aria-live="polite">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <div>
                  <AlertTitle className="font-bold text-base">Corrections requises</AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 space-y-4">
                      <div>
                        <p className="font-medium text-sm mb-1" id={`revision-comment-label-${latestCeRevision.userId}`}>Commentaire de révision :</p>
                        <blockquote className="border-l-2 border-l-destructive/30 pl-4 italic text-muted-foreground bg-destructive/5 p-3 rounded-r">
                          "{latestCeRevision.comment}"
                        </blockquote>
                      </div>
                      <div className="text-xs space-y-2">
                        <p className="font-medium">
                          {revisionUser 
                            ? `${revisionUser.fullName} (${revisionUser.role})` 
                            : 'Contrôleur d'État'} • {revisionDate}
                        </p>
                        <p className="text-muted-foreground italic">
                          Veuillez corriger le DAO en le retournant au ST, ou le transmettre à nouveau au CE si les remarques sont résolues.
                        </p>
                      </div>
                    </div>
                  </AlertDescription>
                </div>
              </div>
            </Alert>)}</>
          );
        }
        return null;
      })()} */}
      <div className="flex flex-wrap gap-4 items-center">
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Send className="mr-2 h-4 w-4" />
              Transmettre au CE pour Validation
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Transmettre au CE ?</DialogTitle>
              <DialogDescription>
                Le DAO sera envoyé au {CE_FULL_NAME} pour approbation finale avant l'appel d'offres. Assurez-vous que
                toutes les corrections du ST ont été intégrées.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              {!project.dao.reference && (
                <div className="space-y-2">
                  <Label htmlFor="dao-reference">
                    Référence du DAO <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="dao-reference"
                    value={daoReference}
                    onChange={e => setDaoReference(e.target.value)}
                    placeholder="Ex: 05/2025"
                    aria-describedby="reference-help reference-check"
                    aria-invalid={daoReferenceCheck.status === 'taken'}
                    required
                  />
                  <p id="reference-help" className="text-xs text-muted-foreground">
                    La référence du DAO est obligatoire et unique (format : numéro/année, ex. 05/2025)
                  </p>
                  {daoReferenceMessage && (
                    <p
                      id="reference-check"
                      role={daoReferenceCheck.status === 'taken' ? 'alert' : 'status'}
                      className={cn(
                        'text-xs',
                        daoReferenceCheck.status === 'taken' ? 'text-destructive' : 'text-muted-foreground'
                      )}
                    >
                      {daoReferenceMessage}
                    </p>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label>Date de l'action</Label>
                <Popover open={isSendDatePickerOpen} onOpenChange={setIsSendDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant={'outline'}
                      className={cn(
                        'w-full justify-start text-left font-normal',
                        !actionDate && 'text-muted-foreground'
                      )}
                      aria-label="Sélectionner une date"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      disabled={actionDateDisabled(lastActionDate)}
                      mode="single"
                      selected={actionDate}
                      onSelect={d => {
                        setActionDate(d);
                        setIsSendDatePickerOpen(false);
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
                  onClick={() => handleSendToCE(actionDate!, daoReference || undefined)}
                  disabled={
                    !actionDate ||
                    (!project.dao.reference &&
                      (!daoReference.trim() ||
                        daoReferenceCheck.status === 'taken' ||
                        daoReferenceCheck.status === 'checking'))
                  }
                  aria-label={`Confirmer et transmettre le DAO au ${CE_FULL_NAME}`}
                >
                  Confirmer et Transmettre
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <X className="mr-2 h-4 w-4" />
              Retourner au ST pour Corrections
            </Button>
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
                  onChange={e => setComments(e.target.value)}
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
                      variant={'outline'}
                      className={cn(
                        'w-full justify-start text-left font-normal',
                        !actionDate && 'text-muted-foreground'
                      )}
                      aria-label="Sélectionner une date"
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      disabled={actionDateDisabled(lastActionDate)}
                      mode="single"
                      selected={actionDate}
                      onSelect={d => {
                        setActionDate(d);
                        setIsReturnDatePickerOpen(false);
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
