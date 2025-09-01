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

  return (
    <header 
      className={`space-y-4 p-4 rounded-lg border ${content.bgColor}`}
      role="banner"
      aria-labelledby="management-header-title"
    >
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className={`p-2 rounded-lg bg-white shadow-sm ${content.color}`}>
            <IconComponent className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 
              id="management-header-title"
              className="text-lg font-medium text-gray-900 truncate"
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
                variant="ghost" 
                size="sm" 
                className="text-muted-foreground hover:text-foreground focus:text-foreground"
                aria-label="Changer le mode de gestion"
              >
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem 
                onClick={() => onModeChange('overview')}
                className={managementMode === 'overview' ? 'bg-primary/10' : ''}
              >
                <FolderOpen className="h-4 w-4 mr-3" aria-hidden="true" />
                Vue générale
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => onModeChange('add')}
                className={managementMode === 'add' ? 'bg-primary/10' : ''}
              >
                <Plus className="h-4 w-4 mr-3" aria-hidden="true" />
                Ajouter des documents
              </DropdownMenuItem>
              {documentsCount > 0 && (
                <>
                  <DropdownMenuItem 
                    onClick={() => onModeChange('edit')}
                    className={managementMode === 'edit' ? 'bg-primary/10' : ''}
                  >
                    <Edit className="h-4 w-4 mr-3" aria-hidden="true" />
                    Éditer des documents
                  </DropdownMenuItem>
                  <DropdownMenuItem 
                    onClick={() => onModeChange('view')}
                    className={managementMode === 'view' ? 'bg-primary/10' : ''}
                  >
                    <Eye className="h-4 w-4 mr-3" aria-hidden="true" />
                    Consulter les documents
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => onModeChange('delete')}
                    className={`text-destructive focus:text-destructive focus:bg-red-50 ${
                      managementMode === 'delete' ? 'bg-red-50' : ''
                    }`}
                  >
                    <Trash2 className="h-4 w-4 mr-3" aria-hidden="true" />
                    Supprimer des documents
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground focus:text-foreground"
            aria-label="Fermer la gestion des documents"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Mode-specific action section */}
      <div className="flex gap-2 flex-wrap">
        {managementMode === 'add' && (
          <div className="text-sm text-muted-foreground">
            Utilisez l'interface de téléversement ci-dessous pour ajouter des documents
          </div>
        )}
        
        {managementMode === 'edit' && (
          <div className="text-sm text-muted-foreground">
            Cliquez sur les actions d'édition dans la liste des documents ci-dessous
          </div>
        )}
        
        {managementMode === 'delete' && (
          <div 
            className="text-sm text-destructive flex items-center gap-2"
            role="alert"
            aria-live="polite"
          >
            <span aria-hidden="true">⚠️</span>
            Utilisez les actions de suppression avec précaution
          </div>
        )}
        
        {managementMode === 'view' && (
          <div className="text-sm text-muted-foreground">
            Consultez les détails et téléchargez les documents
          </div>
        )}
      </div>
    </header>
  );
}