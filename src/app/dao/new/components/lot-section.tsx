'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { FormFieldset } from '@/components/ui/form-field';
import { Plus } from 'lucide-react';
import { LotCard } from './lot-card';
import { formatMAD } from '@/lib/format-amount';
import { computeTotalBudget, type FormLot } from '@/lib/dao-form';

export { areLotsValid, getLotErrors, computeTotalBudget } from '@/lib/dao-form';

interface LotSectionProps {
  lots: FormLot[];
  onLotsChange: (lots: FormLot[]) => void;
  disabled?: boolean;
  /** Field errors keyed by input id; only shown after a submit attempt */
  errors?: Record<string, string>;
}

export function LotSection({ lots, onLotsChange, disabled, errors }: LotSectionProps) {
  const totalBudget = useMemo(() => computeTotalBudget(lots), [lots]);

  const handleAddLot = () => {
    const nextNumber = lots.length > 0 ? Math.max(...lots.map(l => parseInt(l.lotNumber) || 0)) + 1 : 1;
    onLotsChange([...lots, { lotNumber: String(nextNumber), title: '', description: '', estimatedBudget: '' }]);
    // the new lot's title, so the user can type straight away
    requestAnimationFrame(() => document.getElementById(`lot-title-${lots.length}`)?.focus());
  };

  const handleRemoveLot = (lotIndex: number) => {
    if (lots.length <= 1) return;
    const filtered = lots.filter((_, i) => i !== lotIndex);
    // Re-number sequentially
    onLotsChange(filtered.map((lot, i) => ({ ...lot, lotNumber: String(i + 1) })));
  };

  const handleLotChange = (lotIndex: number, field: keyof FormLot, value: string) => {
    onLotsChange(lots.map((lot, i) => (i === lotIndex ? { ...lot, [field]: value } : lot)));
  };

  return (
    <FormFieldset legend="Lots" required className="space-y-3">
      <div className="space-y-4">
        {lots.map((lot, index) => (
          <LotCard
            key={lot.id ?? `lot-${index}`}
            lot={lot}
            lotIndex={index}
            totalLots={lots.length}
            showDelete={lots.length > 1}
            disabled={disabled}
            errors={errors}
            onRemove={handleRemoveLot}
            onChange={handleLotChange}
          />
        ))}
      </div>

      <div className="flex justify-center">
        <Button type="button" variant="outline" size="sm" onClick={handleAddLot} disabled={disabled}>
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Ajouter un lot
        </Button>
      </div>

      <div className="flex items-center justify-end border-t pt-4">
        <div className="flex items-center gap-4 rounded-lg bg-primary-subtle px-4 py-3" aria-live="polite">
          <span className="text-sm font-medium text-muted-foreground">Montant total estimé :</span>
          <span className="text-lg font-semibold text-primary-text">{formatMAD(totalBudget)}</span>
        </div>
      </div>
    </FormFieldset>
  );
}
