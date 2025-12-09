'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Trash2 } from 'lucide-react';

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
    onRemove: (lotIndex: number) => void;
    onChange: (lotIndex: number, field: keyof FormLot, value: string) => void;
}

export function LotCard({ lot, lotIndex, totalLots, showDelete, disabled, onRemove, onChange }: LotCardProps) {
    return (
        <div className="border rounded-lg p-4 bg-muted/30 space-y-4">
            <div className="flex items-center justify-between">
                <span className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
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
                    <Label htmlFor={`lot-title-${lotIndex}`}>Titre du lot *</Label>
                    <Input
                        id={`lot-title-${lotIndex}`}
                        placeholder="e.g., Infrastructure réseau"
                        value={lot.title}
                        onChange={(e) => onChange(lotIndex, 'title', e.target.value)}
                        disabled={disabled}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor={`lot-budget-${lotIndex}`}>Montant estimé (MAD) *</Label>
                    <Input
                        id={`lot-budget-${lotIndex}`}
                        type="number"
                        placeholder="e.g., 500000"
                        value={lot.estimatedBudget}
                        onChange={(e) => onChange(lotIndex, 'estimatedBudget', e.target.value)}
                        disabled={disabled}
                    />
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor={`lot-description-${lotIndex}`}>Description du lot</Label>
                <Textarea
                    id={`lot-description-${lotIndex}`}
                    placeholder="Description détaillée du lot..."
                    value={lot.description}
                    onChange={(e) => onChange(lotIndex, 'description', e.target.value)}
                    disabled={disabled}
                    rows={2}
                />
            </div>
        </div>
    );
}
