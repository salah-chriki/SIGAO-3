'use client';

import React from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { FileText, User } from 'lucide-react';
import { useDocumentOwnership } from '@/lib/document-ownership-context';
import type { Document } from '@/lib/types';

export type DocumentFilterType = 'all' | 'mine';

export interface DocumentFiltersProps {
  /**
   * Current active filter
   */
  currentFilter: DocumentFilterType;
  
  /**
   * Callback when filter changes
   */
  onFilterChange: (filter: DocumentFilterType) => void;
  
  /**
   * All documents to calculate counts from
   */
  documents: Document[];
  
  /**
   * Additional CSS classes
   */
  className?: string;
}

/**
 * Document filters component for ownership-based filtering
 * Provides "My Documents" and "All Documents" filter options with document counts
 */
export function DocumentFilters({
  currentFilter,
  onFilterChange,
  documents,
  className = ''
}: DocumentFiltersProps) {
  const { currentUser } = useDocumentOwnership();

  // Calculate document counts
  const totalCount = documents.length;
  const ownedCount = currentUser 
    ? documents.filter(doc => doc.uploadedBy === currentUser.id).length 
    : 0;

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <FileText className="h-4 w-4" aria-hidden="true" />
        <span>Filtrer:</span>
      </div>
      
      <Tabs 
        value={currentFilter} 
        onValueChange={(value) => onFilterChange(value as DocumentFilterType)}
        className="w-auto"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger 
            value="all" 
            className="flex items-center gap-2 text-sm"
            aria-label={`Tous les documents (${totalCount})`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tous les documents</span>
            <Badge 
              variant="secondary" 
              className="ml-1 text-xs px-1.5 py-0.5"
              aria-label={`${totalCount} documents au total`}
            >
              {totalCount}
            </Badge>
          </TabsTrigger>
          
          <TabsTrigger 
            value="mine" 
            className="flex items-center gap-2 text-sm"
            aria-label={`Mes documents (${ownedCount})`}
            disabled={!currentUser}
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mes documents</span>
            <Badge 
              variant="secondary" 
              className="ml-1 text-xs px-1.5 py-0.5"
              aria-label={`${ownedCount} documents que vous possédez`}
            >
              {ownedCount}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}

/**
 * Hook to filter documents based on ownership
 * @param documents - Array of documents to filter
 * @param filterType - Type of filter to apply ('all' | 'mine')
 * @returns Filtered array of documents
 */
export function useDocumentFilter(documents: Document[], filterType: DocumentFilterType): Document[] {
  const { currentUser } = useDocumentOwnership();

  return React.useMemo(() => {
    if (filterType === 'mine') {
      if (!currentUser) {
        return [];
      }
      return documents.filter(doc => doc.uploadedBy === currentUser.id);
    }
    return documents;
  }, [documents, filterType, currentUser]);
}

/**
 * Hook to manage document filter state with session persistence
 * @param initialFilter - Initial filter value (defaults to 'all')
 * @returns Tuple of [currentFilter, setFilter] with session persistence
 */
export function useDocumentFilterState(initialFilter: DocumentFilterType = 'all'): [DocumentFilterType, (filter: DocumentFilterType) => void] {
  const [filter, setFilter] = React.useState<DocumentFilterType>(() => {
    // Try to restore from sessionStorage
    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('documentFilter');
      if (saved === 'all' || saved === 'mine') {
        return saved;
      }
    }
    return initialFilter;
  });

  const setFilterWithPersistence = React.useCallback((newFilter: DocumentFilterType) => {
    setFilter(newFilter);
    // Persist to sessionStorage
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('documentFilter', newFilter);
    }
  }, []);

  return [filter, setFilterWithPersistence];
}