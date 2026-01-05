'use client';

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Plus } from 'lucide-react';
import { LotCard, type FormLot } from './lot-card';

interface LotSectionProps {
    lots: FormLot[];
    onLotsChange: (lots: FormLot[]) => void;
    disabled?: boolean;
}

export function LotSection({ lots, onLotsChange, disabled }: LotSectionProps) {
    // Computed total budget from all lots
    const totalBudget = useMemo(() => {
        return lots.reduce((sum, lot) => sum + (parseFloat(lot.estimatedBudget) || 0), 0);
    }, [lots]);

    const handleAddLot = () => {
        const nextNumber = lots.length > 0 ? Math.max(...lots.map(l => parseInt(l.lotNumber) || 0)) + 1 : 1;
        onLotsChange([...lots, { lotNumber: String(nextNumber), title: '', description: '', estimatedBudget: '' }]);
    };

    const handleRemoveLot = (lotIndex: number) => {
        if (lots.length <= 1) return;
        const filtered = lots.filter((_, i) => i !== lotIndex);
        // Re-number sequentially
        onLotsChange(filtered.map((lot, i) => ({ ...lot, lotNumber: String(i + 1) })));
    };

    const handleLotChange = (lotIndex: number, field: keyof FormLot, value: string) => {
        onLotsChange(lots.map((lot, i) => i === lotIndex ? { ...lot, [field]: value } : lot));
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center">
                <Label>Lots *</Label>
            </div>

            <div className="space-y-4">
                {lots.map((lot, index) => (
                    <LotCard
                        key={lot.id ?? `lot-${index}`}
                        lot={lot}
                        lotIndex={index}
                        totalLots={lots.length}
                        showDelete={lots.length > 1}
                        disabled={disabled}
                        onRemove={handleRemoveLot}
                        onChange={handleLotChange}
                    />
                ))}
            </div>
            
            <div className="flex justify-center">
                <Button type="button" variant="outline" size="sm" onClick={handleAddLot} disabled={disabled}>
                    <Plus className="mr-2 h-4 w-4" />
                    Ajouter un lot
                </Button>
            </div>

            {/* Total Budget Display */}
            <div className="flex items-center justify-end border-t pt-4">
                <div className="flex items-center gap-4 bg-primary/5 rounded-lg px-4 py-3">
                    <span className="text-sm font-medium text-muted-foreground">Montant total estimé:</span>
                    <span className="text-lg font-bold text-primary">
                        {totalBudget.toLocaleString('fr-FR')} MAD
                    </span>
                </div>
            </div>
        </div>
    );
}

// Validation helper
export function areLotsValid(lots: FormLot[]): boolean {
    return lots.length > 0 && lots.every(lot =>
        lot.title.trim() !== '' &&
        parseFloat(lot.estimatedBudget) > 0
    );
}

// Budget computation helper
export function computeTotalBudget(lots: FormLot[]): number {
    return lots.reduce((sum, lot) => sum + (parseFloat(lot.estimatedBudget) || 0), 0);
}
