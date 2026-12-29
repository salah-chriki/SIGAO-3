'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Trash2 } from 'lucide-react';
import { lotName, type FormLot } from '@/lib/dao-form';

export type { FormLot };

interface LotCardProps {
  lot: FormLot;
  lotIndex: number;
  totalLots: number;
  showDelete: boolean;
  disabled?: boolean;
  errors?: Record<string, string>;
  onRemove: (lotIndex: number) => void;
  onChange: (lotIndex: number, field: keyof FormLot, value: string) => void;
}

export function LotCard({ lot, lotIndex, totalLots, showDelete, disabled, errors, onRemove, onChange }: LotCardProps) {
  const titleId = `lot-title-${lotIndex}`;
  const budgetId = `lot-budget-${lotIndex}`;
  const name = lotName(lot, totalLots);
  return (
    // one group per lot, named after it: "Lot 2, Titre du lot" rather than three "Titre du lot" in a row
    <fieldset className="relative min-w-0 space-y-4 rounded-md border bg-muted-subtle p-4" disabled={disabled}>
      {/* first child of the fieldset (or it names nothing); floated so it sits inside the card, not on its border */}
      <legend className="float-left mb-2 inline-flex items-center rounded-sm bg-primary-subtle px-3 py-1 text-sm font-medium text-primary-text">
        {name}
      </legend>
      {showDelete && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onRemove(lotIndex)}
          className="absolute right-3 top-3 h-8 w-8 text-muted-foreground hover:text-destructive"
          aria-label={`Supprimer le ${name.toLowerCase()}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}

      <div className="clear-both grid gap-4 pt-1 md:grid-cols-2">
        <FormField id={titleId} label="Titre du lot" required error={errors?.[titleId]}>
          <Input
            placeholder="ex. : Infrastructure réseau"
            value={lot.title}
            onChange={e => onChange(lotIndex, 'title', e.target.value)}
            maxLength={500}
          />
        </FormField>
        <FormField
          id={budgetId}
          label="Montant estimé (MAD)"
          hint="En chiffres, décimales après une virgule : 1 250 000,50"
          required
          error={errors?.[budgetId]}
        >
          {/* text, not type=number: a number field drops "1 250 000,50" (spaces, comma) and changes on scroll */}
          <Input
            inputMode="decimal"
            autoComplete="off"
            placeholder="ex. : 500 000"
            value={lot.estimatedBudget}
            onChange={e => onChange(lotIndex, 'estimatedBudget', e.target.value)}
          />
        </FormField>
      </div>

      <FormField id={`lot-description-${lotIndex}`} label="Description du lot">
        <Textarea
          placeholder="Description détaillée du lot…"
          value={lot.description}
          onChange={e => onChange(lotIndex, 'description', e.target.value)}
          rows={2}
        />
      </FormField>
    </fieldset>
  );
}
