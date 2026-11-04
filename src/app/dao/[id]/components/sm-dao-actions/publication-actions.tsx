'use client';

import { Button } from '@/components/ui/button';
import { CE_FULL_NAME } from '@/lib/organization';
import { actionDateDisabled } from '@/lib/action-date';
import { Send, FileSignature, Megaphone, CalendarIcon, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Project, Document } from '@/lib/types';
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
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { hasDgApprovalDocument } from './dg-approval';
import { DgApprovalCard } from './dg-approval-card';

interface PublicationActionsProps {
  project: Project;
  /** Document-store-aware list from the parent view (the source of truth for documents). */
  documents: Document[];
  /** Switches to the Documents tab so the DG agreement can be uploaded. */
  onGoToDocuments: () => void;
  /** A document uploaded from the action area (the DG agreement), to add to the parent's document list */
  onDocumentAdded?: (document: Document) => void;
  handleTransmitToCommission: (actionDate: Date) => void;
  handleSignDao: (actionDate: Date) => void;
  handlePublishTender: (actionDate: Date, overrideJustification?: string) => void;
}

// Same minimum as the API (ProjectService.OverrideJustificationMinLength)
const OVERRIDE_JUSTIFICATION_MIN = 20;

export function PublicationActions({
  project,
  documents,
  onGoToDocuments,
  onDocumentAdded,
  handleTransmitToCommission,
  handleSignDao,
  handlePublishTender,
}: PublicationActionsProps) {
  const [actionDate, setActionDate] = useState<Date | undefined>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [overrideJustification, setOverrideJustification] = useState('');

  // DG approval is satisfied as soon as an "Accord du DG" document is present on the DAO.
  const hasDgApproval = useMemo(() => hasDgApprovalDocument(documents), [documents]);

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

  // SB estimation verdict, read from history (no dedicated field — mirrors recentCeComment).
  // The latest SB estimation action tells us validated vs. réserve; its details carry the comment.
  const sbEstimationVerdict = useMemo(() => {
    const sbEvent = project.history
      .filter(h => h.action.includes('DAO_ESTIMATION_VALIDATED_SB') || h.action.includes('DAO_ESTIMATION_REJECTED_SB'))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
    if (!sbEvent) return null;
    return { approved: sbEvent.action.includes('DAO_ESTIMATION_VALIDATED_SB'), comment: sbEvent.details };
  }, [project.history]);
  // Publishing now would override the SB's réserve: a written justification is required (audit R6)
  const sbReserveOpen = !!sbEstimationVerdict && !sbEstimationVerdict.approved;

  const handleDialogOpen = (open: boolean) => {
    if (!open) return;
    const today = new Date();
    const defaultDate = today;
    setActionDate(defaultDate);
  };

  return (
    <div className="space-y-4">
      {/* {recentCeComment && (
        <Alert variant="default" className="border-l-4 border-l-info">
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

      {sbEstimationVerdict && (
        <Alert
          variant={sbEstimationVerdict.approved ? 'default' : 'destructive'}
          className={cn('border-l-4', sbEstimationVerdict.approved ? 'border-l-success' : 'border-l-warning')}
        >
          {sbEstimationVerdict.approved ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <AlertTitle>
            {sbEstimationVerdict.approved
              ? 'Estimation validée par le Service Budget'
              : "Réserve du Service Budget sur l'estimation"}
          </AlertTitle>
          <AlertDescription>
            {sbEstimationVerdict.approved
              ? "Le SB a validé l'estimation de l'appel d'offres."
              : "Le SB a émis une réserve sur l'estimation. Examinez ses remarques avant de publier."}
            {sbEstimationVerdict.comment && <p className="mt-2 italic">"{sbEstimationVerdict.comment}"</p>}
          </AlertDescription>
        </Alert>
      )}

      {!project.dao.isPublished && (
        <DgApprovalCard
          documents={documents}
          onGoToDocuments={onGoToDocuments}
          daoId={project.id}
          onDocumentAdded={onDocumentAdded}
        />
      )}

      <h4 className="font-semibold">Publication de l'Appel d'Offres</h4>
      <Alert>
        <Megaphone className="h-4 w-4" />
        <AlertTitle>Prêt pour Publication</AlertTitle>
        <AlertDescription>
          {!project.dao.daoSigned
            ? "L'appel d'offres a été validé. Veuillez maintenant signer le dossier."
            : !project.dao.isPublished
              ? "Appel d'offres signé. Vous pouvez maintenant publier l'appel d'offres."
              : "Appel d'offres publié. Transmettez-le à la commission d'appel d'offres."}
        </AlertDescription>
      </Alert>

      {!project.dao.daoSigned && (
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <FileSignature className="mr-2 h-4 w-4" />
              Signer l'Appel d'Offres
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmer la signature ?</DialogTitle>
              <DialogDescription>
                Cette action enregistrera votre signature sur le Dossier d'Appel d'Offres.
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
                <Button onClick={() => handleSignDao(actionDate!)} disabled={!actionDate}>
                  Confirmer la Signature
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {project.dao.daoSigned && !project.dao.isPublished && (
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="success" disabled={!hasDgApproval}>
              <Megaphone className="mr-2 h-4 w-4" />
              Publier l'Appel d'Offres
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmer la publication ?</DialogTitle>
              <DialogDescription>
                L'appel d'offres sera marqué comme publié. Il passera à l'étape « Appel d'Offres » lors de sa
                transmission à la commission. Cette action est irréversible.
              </DialogDescription>
            </DialogHeader>
            {sbReserveOpen && (
              <Alert variant="destructive" className="border-l-4 border-l-warning">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Le SB a émis une réserve sur l'estimation</AlertTitle>
                <AlertDescription>
                  {sbEstimationVerdict?.comment ? (
                    <span className="italic">« {sbEstimationVerdict.comment} »</span>
                  ) : (
                    'Aucun commentaire.'
                  )}
                  <br />
                  Publier malgré cette réserve est une décision du Service Marché : elle sera enregistrée avec votre
                  justification et le SB en sera informé.
                </AlertDescription>
              </Alert>
            )}
            <div className="space-y-2 py-4">
              {sbReserveOpen && (
                <div className="space-y-2 pb-2">
                  <Label htmlFor="override-justification">
                    Justification de la publication malgré la réserve <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="override-justification"
                    value={overrideJustification}
                    onChange={e => setOverrideJustification(e.target.value)}
                    aria-describedby="override-justification-help"
                    placeholder="Pourquoi la publication est-elle maintenue ?"
                  />
                  <p id="override-justification-help" className="text-xs text-muted-foreground">
                    Obligatoire, {OVERRIDE_JUSTIFICATION_MIN} caractères minimum ({overrideJustification.trim().length}/
                    {OVERRIDE_JUSTIFICATION_MIN}).
                  </p>
                </div>
              )}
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
                <Button
                  onClick={() =>
                    handlePublishTender(actionDate!, sbReserveOpen ? overrideJustification.trim() : undefined)
                  }
                  variant="success"
                  disabled={
                    !actionDate || (sbReserveOpen && overrideJustification.trim().length < OVERRIDE_JUSTIFICATION_MIN)
                  }
                >
                  {sbReserveOpen ? 'Publier malgré la réserve' : 'Confirmer et Publier'}
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {project.dao.daoSigned && project.dao.isPublished && (
        <Dialog onOpenChange={handleDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Send className="mr-2 h-4 w-4" />
              Transmettre à la commission
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmer la transmission ?</DialogTitle>
              <DialogDescription>
                Cette action enregistrera la transmission de l'appel d'offres à la commission.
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
                <Button onClick={() => handleTransmitToCommission(actionDate!)} disabled={!actionDate}>
                  Confirmer
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
