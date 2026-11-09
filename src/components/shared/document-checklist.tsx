'use client';

import React, { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Document, ProjectStage } from '@/lib/types';
import { getRequiredDocumentsForStage } from '@/lib/required-documents-config';
import { useDocumentConsultation } from '@/hooks/useDocumentConsultation';

interface DocumentChecklistProps {
  documents: Document[];
  currentStage: ProjectStage;
  projectId: string;
  className?: string;
  currentUserId?: string;
}

/**
 * Component that displays a checklist of required documents for the current phase
 * Shows which documents are present and which have been consulted by the user
 */
export function DocumentChecklist({
  documents,
  currentStage,
  projectId,
  className,
  currentUserId,
}: DocumentChecklistProps) {
  const { isConsulted } = useDocumentConsultation(projectId);

  const requiredCategories = useMemo(() => getRequiredDocumentsForStage(currentStage), [currentStage]);

  // Map required categories to actual documents
  const checklistItems = useMemo(() => {
    return requiredCategories.map(category => {
      const doc = documents.find(d => d.category === category);
      const hasDocument = !!doc;
      const isViewed = doc ? isConsulted(doc.id || doc.name || '') || doc.uploadedBy === currentUserId : false;

      return {
        category,
        document: doc,
        hasDocument,
        isViewed,
        status: hasDocument && isViewed ? 'completed' : hasDocument ? 'pending' : 'missing',
      };
    });
  }, [requiredCategories, documents, isConsulted, currentUserId]);

  const completedCount = checklistItems.filter(item => item.status === 'completed').length;
  const isComplete = completedCount === checklistItems.length && checklistItems.length > 0;

  if (requiredCategories.length === 0) {
    return null;
  }

  return (
    <Card className={cn('bg-muted border-border shadow-sm overflow-hidden', className)}>
      <div className="px-4 py-3 border-b bg-card flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2 text-muted-foreground">
          {isComplete ? (
            <CheckCircle2 className="h-4 w-4 text-success" />
          ) : (
            <Clock className="h-4 w-4 text-warning-text" />
          )}
          Documents requis pour cette étape
        </h3>
        <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-1 rounded-full">
          {completedCount}/{checklistItems.length}
        </span>
      </div>

      <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {checklistItems.map(item => (
          <div
            key={item.category}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-md border text-xs transition-all',
              item.status === 'completed' && 'bg-success-subtle border-success-border text-success',
              item.status === 'pending' && 'bg-warning-subtle border-warning-border text-warning-text',
              item.status === 'missing' && 'bg-destructive-subtle border-destructive-border text-destructive'
            )}
          >
            {item.status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
            {item.status === 'pending' && <Clock className="h-3.5 w-3.5 shrink-0" />}
            {item.status === 'missing' && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}

            <span className="font-medium truncate flex-1" title={item.category}>
              {item.category}
            </span>

            <span className="text-xs font-medium uppercase tracking-wide">
              {item.status === 'completed' && 'OK'}
              {item.status === 'pending' && 'À LIRE'}
              {item.status === 'missing' && 'MANQUANT'}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
