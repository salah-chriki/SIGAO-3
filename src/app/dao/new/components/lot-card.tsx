'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Trash2 } from 'lucide-react';
import { FieldError, fieldErrorId, invalidFieldClass } from '@/components/ui/field-error';

// Form lot type - uses string for budget input
export interface FormLot {
  id?: string;
  lotNumber: string;
  title: string;
  description: string;
  estimatedBudget: string;
}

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
  const titleError = errors?.[titleId];
  const budgetError = errors?.[budgetId];
  return (
    <div className="border rounded-lg p-4 bg-muted-subtle space-y-4">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center rounded-full bg-primary-subtle px-3 py-1 text-sm font-medium text-primary-text">
          {totalLots === 1 ? 'Lot unique' : `Lot ${lot.lotNumber}`}
        </span>
        {showDelete && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onRemove(lotIndex)}
            disabled={disabled}
            className="h-8 w-8 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
            <span className="sr-only">Supprimer le lot</span>
          </Button>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor={titleId}>Titre du lot *</Label>
          <Input
            id={titleId}
            placeholder="ex. : Infrastructure réseau"
            value={lot.title}
            onChange={e => onChange(lotIndex, 'title', e.target.value)}
            disabled={disabled}
            aria-required="true"
            aria-invalid={!!titleError}
            aria-describedby={titleError ? fieldErrorId(titleId) : undefined}
            className={invalidFieldClass}
          />
          <FieldError fieldId={titleId} message={titleError} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={budgetId}>Montant estimé (MAD) *</Label>
          <Input
            id={budgetId}
            type="number"
            placeholder="ex. : 500000"
            value={lot.estimatedBudget}
            onChange={e => onChange(lotIndex, 'estimatedBudget', e.target.value)}
            disabled={disabled}
            min={0}
            aria-required="true"
            aria-invalid={!!budgetError}
            aria-describedby={budgetError ? fieldErrorId(budgetId) : undefined}
            className={invalidFieldClass}
          />
          <FieldError fieldId={budgetId} message={budgetError} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`lot-description-${lotIndex}`}>Description du lot</Label>
        <Textarea
          id={`lot-description-${lotIndex}`}
          placeholder="Description détaillée du lot…"
          value={lot.description}
          onChange={e => onChange(lotIndex, 'description', e.target.value)}
          disabled={disabled}
          rows={2}
        />
      </div>
    </div>
  );
}
