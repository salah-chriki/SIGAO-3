
'use client';

import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { CalendarIcon, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { fr } from "date-fns/locale";

interface ActionDialogWithDateProps {
  triggerButton: React.ReactNode;
  title: string;
  description: string;
  onConfirm: (date: Date) => void;
  lastActionDate: Date;
  isLoading?: boolean;
  confirmButtonText?: string;
  confirmButtonVariant?: ButtonProps['variant'];
}

export function ActionDialogWithDate({
  triggerButton,
  title,
  description,
  onConfirm,
  lastActionDate,
  isLoading = false,
  confirmButtonText = 'Confirmer',
  confirmButtonVariant = 'default'
}: ActionDialogWithDateProps) {
  const [actionDate, setActionDate] = useState<Date | undefined>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const handleDialogOpen = (open: boolean) => {
    if (open) {
      const today = new Date();
      const defaultDate = lastActionDate > today ? lastActionDate : today;
      setActionDate(defaultDate);
    }
    setIsDialogOpen(open);
  };
  
  const handleConfirm = () => {
    if (actionDate) {
      onConfirm(actionDate);
      // Optionally close dialog on confirm, can be controlled from parent if needed
      // setIsDialogOpen(false); 
    }
  }

  return (
    <Dialog open={isDialogOpen} onOpenChange={handleDialogOpen}>
      <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-4">
          <Label>Date de l'action</Label>
          <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
            <PopoverTrigger asChild>
              <Button
                variant={"outline"}
                className={cn("w-full justify-start text-left font-normal", !actionDate && "text-muted-foreground")}
                disabled={isLoading}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {actionDate ? format(actionDate, 'd MMMM yyyy', { locale: fr }) : <span>Choisir une date</span>}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={actionDate}
                onSelect={(d) => {
                  setActionDate(d);
                  setIsDatePickerOpen(false);
                }}
                initialFocus
                disabled={{ before: lastActionDate }}
              />
            </PopoverContent>
          </Popover>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isLoading}>Annuler</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button onClick={handleConfirm} variant={confirmButtonVariant} disabled={!actionDate || isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {confirmButtonText}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
