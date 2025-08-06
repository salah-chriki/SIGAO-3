
'use client';

import { Button } from "@/components/ui/button";
import { FileClock, CalendarIcon } from "lucide-react";
import type { Project, User } from "@/lib/types";
import { AddSubmissionDialog } from "./add-submission-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface BiddingActionsProps {
    project: Project;
    user: User;
    handleEndBidding: (actionDate: Date) => void;
}

export function BiddingActions({ project, user, handleEndBidding }: BiddingActionsProps) {
    const [actionDate, setActionDate] = useState<Date | undefined>();
    const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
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

    return (
        <div className="space-y-4">
            <h4 className="font-semibold">Gestion de l'Appel d'Offres</h4>
            <div className="flex flex-wrap gap-4 items-start">
                <Dialog onOpenChange={handleDialogOpen}>
                    <DialogTrigger asChild><Button><FileClock className="mr-2 h-4 w-4" />Clôturer et Passer à l'Attribution</Button></DialogTrigger>
                    <DialogContent>
                        <DialogHeader><DialogTitle>Clôturer l'appel d'offres ?</DialogTitle><DialogDescription>Cette action mettra fin à la période de soumission. Plus aucune offre ne pourra être reçue. Le projet passera à l'étape "Attribution".</DialogDescription></DialogHeader>
                         <div className="space-y-2 py-4">
                            <Label>Date de l'action</Label>
                            <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}><PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}><CalendarIcon className="mr-2 h-4 w-4" />{actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}</Button></PopoverTrigger><PopoverContent className="w-auto p-0"><Calendar mode="single" selected={actionDate} onSelect={(d) => {if(d) setActionDate(d); setIsDatePickerOpen(false);}} initialFocus disabled={{ before: lastActionDate }} /></PopoverContent></Popover>
                        </div>
                        <DialogFooter>
                            <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                            <DialogClose asChild><Button onClick={() => handleEndBidding(actionDate!)} disabled={!actionDate}>Clôturer</Button></DialogClose>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                <AddSubmissionDialog project={project} user={user} />
            </div>
            <p className="text-sm text-muted-foreground">Mettez fin à la période de soumission pour évaluer les offres, ou ajoutez manuellement les offres reçues.</p>
        </div>
    );
}
