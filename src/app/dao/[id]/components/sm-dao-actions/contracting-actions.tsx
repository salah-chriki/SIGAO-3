
'use client';

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Check, Send, CheckSquare, ShieldCheck, CheckCheck, FileSignature, CalendarIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { Project } from "@/lib/types";
import { useState, useMemo } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface ContractingActionsProps {
  project: Project;
  handleApproveMarket: (actionDate: Date) => void;
  handleVisaMarket: (actionDate: Date) => void;
  handleNotifyApproval: (actionDate: Date) => void;
  handleConfirmMarketHandover: (actionDate: Date) => void;
  handleConfirmFinalGuarantee: (actionDate: Date) => void;
  handleStartExecution: (actionDate: Date) => void;
}

const ActionButtonWithDate = ({
    onClick,
    children,
    title,
    description,
    disabledDate,
    buttonProps
}: {
    onClick: (date: Date) => void,
    children: React.ReactNode,
    title: string,
    description: string,
    disabledDate: Date,
    buttonProps?: React.ComponentProps<typeof Button>
}) => {
    const [actionDate, setActionDate] = useState<Date>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
    
    const handleDialogOpen = (open: boolean) => {
      if (!open) return;
      const today = new Date();
      const defaultDate = disabledDate > today ? disabledDate : today;
      setActionDate(defaultDate);
    };

    return (
        <Dialog onOpenChange={handleDialogOpen}>
            <DialogTrigger asChild><Button {...buttonProps}>{children}</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
                <div className="space-y-2 py-4">
                  <Label>Date de l'action</Label>
                  <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                    <PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger>
                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: disabledDate }}/></PopoverContent>
                  </Popover>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                    <DialogClose asChild><Button onClick={() => onClick(actionDate!)} disabled={!actionDate}>Confirmer</Button></DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};


export function ContractingActions({
  project,
  handleApproveMarket,
  handleVisaMarket,
  handleNotifyApproval,
  handleConfirmMarketHandover,
  handleConfirmFinalGuarantee,
  handleStartExecution
}: ContractingActionsProps) {
  const visaRequired = project.dao.estimatedBudget >= 1000000;
  
  const lastActionDate = useMemo(() => {
    if (project.history.length === 0) return new Date();
    const dates = project.history
        .map(h => new Date(h.actionDate ?? h.timestamp))
        .sort((a, b) => b.getTime() - a.getTime());
    return dates[0];
  }, [project.history]);

  const contractSteps = [
    { label: "Signature Technique (ST)", completed: !!project.contract?.signedByST },
    { label: "Engagement Budgétaire (SB)", completed: !!project.contract?.budgetApproved },
    { label: "Approbation Marché (SM)", completed: !!project.contract?.marketApproved },
    visaRequired ? { label: "Visa Marché (SM)", completed: !!project.contract?.marketVisa } : null,
    { label: "Notification au Prestataire (SM)", completed: !!project.contract?.approvalNotified },
    { label: "Remise du Marché (SM)", completed: !!project.contract?.prestataireSigned },
    { label: "Dépôt Caution Définitive (SM)", completed: !!project.contract?.finalGuaranteeUrl },
    { label: "Ordre de Service (SM)", completed: !!project.contract?.serviceOrderUrl },
  ].filter(Boolean) as { label: string; completed: boolean }[];


  return (
    <div className="space-y-4">
      <h4 className="font-semibold">Workflow de Contractualisation</h4>
      <div className="p-4 border rounded-lg space-y-4">
        <Alert>
          <AlertTitle>Suivi de la Contractualisation</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-5 mt-2 space-y-1 text-sm">
              {contractSteps.map(step => (
                <li key={step.label} className={cn(step.completed && 'text-success line-through')}>
                  {step.label}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {project.contract?.budgetApproved && !project.contract?.marketApproved && (
            <ActionButtonWithDate onClick={handleApproveMarket} title="Approuver le marché ?" description="Vous êtes sur le point d'approuver le marché." disabledDate={lastActionDate}><Check className="mr-2" />Approuver le Marché</ActionButtonWithDate>
          )}

          {visaRequired && project.contract?.marketApproved && !project.contract?.marketVisa && (
            <ActionButtonWithDate onClick={handleVisaMarket} title="Viser le marché ?" description="Vous êtes sur le point d'appliquer un visa sur le marché." disabledDate={lastActionDate}><CheckSquare className="mr-2" />Viser le Marché</ActionButtonWithDate>
          )}

          {!project.contract?.approvalNotified &&
            ((visaRequired && project.contract?.marketVisa) || (!visaRequired && project.contract?.marketApproved)) &&
          (
            <ActionButtonWithDate onClick={handleNotifyApproval} title="Notifier l'approbation ?" description="Une notification sera envoyée au titulaire du marché." disabledDate={lastActionDate}><Send className="mr-2" />Notifier l'approbation au titulaire</ActionButtonWithDate>
          )}

          {project.contract?.approvalNotified && !project.contract?.prestataireSigned && (
            <ActionButtonWithDate onClick={handleConfirmMarketHandover} title="Confirmer la remise ?" description="Vous confirmez que le marché a été remis au prestataire pour signature." disabledDate={lastActionDate}><FileSignature className="mr-2 h-4 w-4" />Confirmer Remise Marché</ActionButtonWithDate>
          )}

          {project.contract?.prestataireSigned && !project.contract?.finalGuaranteeUrl && (
            <ActionButtonWithDate onClick={handleConfirmFinalGuarantee} title="Confirmer le dépôt ?" description="Vous confirmez le dépôt de la caution définitive par le prestataire." disabledDate={lastActionDate}><ShieldCheck className="mr-2 h-4 w-4" />Confirmer Dépôt Caution</ActionButtonWithDate>
          )}

          {project.contract?.finalGuaranteeUrl && !project.contract.serviceOrderUrl && (
            <ActionButtonWithDate 
                onClick={handleStartExecution} 
                title="Démarrer l'exécution ?" 
                description="Un ordre de service sera émis et le prestataire sera notifié pour commencer les travaux. Le projet passera à l'étape 'Exécution'."
                buttonProps={{ variant: "success", disabled: !project.contract?.prestataireSigned || !project.contract?.finalGuaranteeUrl }}
                disabledDate={lastActionDate}
            >
              <CheckCheck className="mr-2 h-4 w-4" />Élaborer l'Ordre de Service
            </ActionButtonWithDate>
          )}
        </div>
      </div>
    </div>
  );
}
