import React from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Edit, Trash2, Eye } from 'lucide-react';
import type { ManagementMode } from './types';

interface ActionButtonsProps {
  documentsCount: number;
  onModeChange: (mode: ManagementMode) => void;
}

/**
 * Compact action buttons component for header placement with improved accessibility
 */
export function ActionButtons({ documentsCount, onModeChange }: ActionButtonsProps) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Button
        onClick={() => onModeChange('add')}
        className="flex items-center gap-2 px-3"
        variant="outline"
        size="sm"
        aria-label="Ajouter de nouveaux documents"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Ajouter</span>
      </Button>

      {documentsCount > 0 && (
        <>
          <Button
            onClick={() => onModeChange('edit')}
            className="flex items-center gap-2 px-3"
            variant="outline"
            size="sm"
            aria-label="Éditer des documents existants"
          >
            <Edit className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Éditer</span>
          </Button>

          <Button
            onClick={() => onModeChange('delete')}
            className="flex items-center gap-2 px-3 text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
            variant="outline"
            size="sm"
            aria-label="Supprimer des documents"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Supprimer</span>
          </Button>

          <Button
            onClick={() => onModeChange('view')}
            className="flex items-center gap-2 px-3"
            variant="outline"
            size="sm"
            aria-label="Consulter les documents"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Consulter</span>
          </Button>
        </>
      )}
    </div>
  );
}
