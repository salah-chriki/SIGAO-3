import React from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Plus, Edit, Trash2, Eye, FolderOpen, MoreVertical, X } from 'lucide-react';
import { useDocumentUtils } from './hooks';
import type { ManagementMode } from './types';

interface ManagementHeaderProps {
  managementMode: ManagementMode;
  documentsCount: number;
  onModeChange: (mode: ManagementMode) => void;
  onClose: () => void;
}

/**
 * Management header component with improved accessibility and responsive design
 */
export function ManagementHeader({
  managementMode,
  documentsCount,
  onModeChange,
  onClose
}: ManagementHeaderProps) {
  const { getManagementContent } = useDocumentUtils();
  const content = getManagementContent(managementMode);
  const IconComponent = content.icon;

  // Mode descriptions for better UX
  const getModeDescription = (mode: ManagementMode): string => {
    switch (mode) {
      case 'add':
        return 'Utilisez l\'interface de téléversement ci-dessous';
      case 'edit':
        return 'Cliquez sur les actions d\'édition dans la liste';
      case 'delete':
        return 'Utilisez les actions de suppression avec précaution';
      case 'view':
        return 'Consultez les détails et téléchargez les documents';
      default:
        return 'Sélectionnez une action ci-dessus ou utilisez les boutons de mode';
    }
  };

  return (
    <header 
      className={`space-y-3 p-3 rounded-lg ${content.bgColor}`}
      role="banner"
      aria-labelledby="management-header-title"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`p-2 rounded-lg bg-white shadow-sm ${content.color}`}>
            <IconComponent className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 
              id="management-header-title"
              className="text-base font-semibold text-gray-900 truncate"
            >
              {content.title}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {content.description}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Mode Switcher Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button 
                variant="outline" 
                size="sm" 
                className="text-muted-foreground hover:text-foreground focus:text-foreground"
                aria-label="Changer le mode de gestion"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline ml-2">Modes</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem 
                onClick={() => onModeChange('overview')}
                className={`${managementMode === 'overview' ? 'bg-primary/10' : ''} py-2`}
              >
                <FolderOpen className="h-4 w-4 mr-2" aria-hidden="true" />
                Vue générale
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => onModeChange('add')}
                className={`${managementMode === 'add' ? 'bg-primary/10' : ''} py-2`}
              >
                <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
                Ajouter des documents
              </DropdownMenuItem>
              {documentsCount > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => onModeChange('edit')}
                    className={`${managementMode === 'edit' ? 'bg-primary/10' : ''} py-2`}
                  >
                    <Edit className="h-4 w-4 mr-2" aria-hidden="true" />
                    Éditer des documents
                  </DropdownMenuItem>
                  <DropdownMenuItem 
                    onClick={() => onModeChange('view')}
                    className={`${managementMode === 'view' ? 'bg-primary/10' : ''} py-2`}
                  >
                    <Eye className="h-4 w-4 mr-2" aria-hidden="true" />
                    Consulter les documents
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => onModeChange('delete')}
                    className={`text-destructive focus:text-destructive focus:bg-red-50 ${
                      managementMode === 'delete' ? 'bg-red-50' : ''
                    } py-2`}
                  >
                    <Trash2 className="h-4 w-4 mr-2" aria-hidden="true" />
                    Supprimer des documents
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground focus:text-foreground"
            aria-label="Fermer la gestion des documents"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Mode-specific action section with improved styling */}
      <div className="flex gap-2 flex-wrap">
        {managementMode === 'delete' ? (
          <div 
            className="text-sm text-destructive flex items-center gap-2 px-3 py-2 bg-red-50 rounded-md"
            role="alert"
            aria-live="polite"
          >
            <span className="font-medium">⚠️ Avertissement:</span>
            {getModeDescription(managementMode)}
          </div>
        ) : (
          <div className="text-sm text-muted-foreground flex items-center gap-2 px-3 py-2 bg-muted/50 rounded-md">
            <span className="font-medium">ℹ️ Information:</span>
            {getModeDescription(managementMode)}
          </div>
        )}
      </div>
    </header>
  );
}