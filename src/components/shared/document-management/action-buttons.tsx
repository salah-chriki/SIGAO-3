import React from 'react';
import { Button } from '@/components/ui/button';
import { Plus, Edit, Trash2, Eye } from 'lucide-react';
import type { ManagementMode } from './types';

interface ActionButtonsProps {
  documentsCount: number;
  onModeChange: (mode: ManagementMode) => void;
}

/**
 * Compact action buttons component for header placement
 */
export function ActionButtons({ documentsCount, onModeChange }: ActionButtonsProps) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      <Button
        onClick={() => onModeChange('add')}
        className="flex items-center gap-1 px-2"
        variant="outline"
        size="sm"
        aria-describedby="add-documents-desc"
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline text-xs">Ajouter</span>
      </Button>
      <div id="add-documents-desc" className="sr-only">
        Téléverser de nouveaux documents
      </div>

      {documentsCount > 0 && (
        <>
          <Button
            onClick={() => onModeChange('edit')}
            className="flex items-center gap-1 px-2"
            variant="outline"
            size="sm"
            aria-describedby="edit-documents-desc"
          >
            <Edit className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline text-xs">Éditer</span>
          </Button>
          <div id="edit-documents-desc" className="sr-only">
            Modifier les métadonnées ou remplacer les fichiers
          </div>

          <Button
            onClick={() => onModeChange('delete')}
            className="flex items-center gap-1 px-2 text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
            variant="outline"
            size="sm"
            aria-describedby="delete-documents-desc"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline text-xs">Supprimer</span>
          </Button>
          <div id="delete-documents-desc" className="sr-only">
            Supprimer définitivement des documents
          </div>

          <Button
            onClick={() => onModeChange('view')}
            className="flex items-center gap-1 px-2"
            variant="outline"
            size="sm"
            aria-describedby="view-documents-desc"
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline text-xs">Consulter</span>
          </Button>
          <div id="view-documents-desc" className="sr-only">
            Visualiser et télécharger les documents
          </div>
        </>
      )}
    </div>
  );
}