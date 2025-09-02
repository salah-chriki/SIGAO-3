import React from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Eye, Download, Settings, Edit, Trash2, MoreVertical, RotateCcw } from 'lucide-react';
import type { DocumentActionsProps } from './types';

/**
 * Document action buttons component with improved accessibility
 */
export function DocumentActions({
  document,
  managementMode,
  onView,
  onDownload,
  onEditMetadata,
  onUpdateFile,
  onDelete
}: DocumentActionsProps) {
  const isDownloadDisabled = !document.id && (!document.url || document.url === '#');

  return (
    <div 
      className="flex items-center gap-1 opacity-100 transition-opacity duration-200"
      role="toolbar"
      aria-label={`Actions pour le document ${document.name}`}
    >
      {/* View and Download - Available in view and overview modes */}
      {(managementMode === 'view' || managementMode === 'overview') && (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onView(document)}
            className="h-8 w-8 p-0 hover:bg-blue-100 focus:bg-blue-100"
            aria-label={`Consulter ${document.name} dans un nouvel onglet`}
            title="Ouvre le document dans un nouvel onglet"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDownload(document)}
            disabled={isDownloadDisabled}
            className="h-8 w-8 p-0 hover:bg-green-100 focus:bg-green-100 disabled:opacity-50"
            aria-label={`Télécharger ${document.name}`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </Button>
        </>
      )}

      {/* Edit actions - Available in edit and overview modes */}
      {(managementMode === 'edit' || managementMode === 'overview') && (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEditMetadata(document)}
            className="h-8 w-8 p-0 hover:bg-blue-100 focus:bg-blue-100"
            aria-label={`Paramètres de ${document.name}`}
            title="Modifier les paramètres du document"
          >
            <Edit className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onUpdateFile(document)}
            className="h-8 w-8 p-0 hover:bg-orange-100 focus:bg-orange-100"
            aria-label={`Remplacer le fichier ${document.name}`}
            title="Remplacer le fichier"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </>
      )}

      {/* Delete action - Available in delete and overview modes */}
      {(managementMode === 'delete' || managementMode === 'overview') && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(document)}
          className="h-8 w-8 p-0 text-destructive hover:text-destructive hover:bg-red-100 focus:bg-red-100"
          aria-label={`Supprimer ${document.name}`}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}

      {/* More actions dropdown - Only in overview mode */}
      {managementMode === 'overview' && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 hover:bg-gray-100 focus:bg-gray-100"
              aria-label={`Plus d'actions pour ${document.name}`}
            >
              <MoreVertical className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem 
              onClick={() => onView(document)}
              title="Ouvre le document dans un nouvel onglet"
            >
              <Eye className="h-4 w-4 mr-3" aria-hidden="true" />
              Consulter (nouvel onglet)
            </DropdownMenuItem>
            <DropdownMenuItem 
              onClick={() => onDownload(document)}
              disabled={isDownloadDisabled}
            >
              <Download className="h-4 w-4 mr-3" aria-hidden="true" />
              Télécharger
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onEditMetadata(document)}>
              <Edit className="h-4 w-4 mr-3" aria-hidden="true" />
              Paramètres du document
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onUpdateFile(document)}>
              <Edit className="h-4 w-4 mr-3" aria-hidden="true" />
              Remplacer le fichier
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => onDelete(document)}
              className="text-destructive focus:text-destructive focus:bg-red-50"
            >
              <Trash2 className="h-4 w-4 mr-3" aria-hidden="true" />
              Supprimer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}