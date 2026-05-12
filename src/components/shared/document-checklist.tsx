'use client';

import React, { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Document, ProjectStage } from '@/lib/types';
import { getRequiredDocumentsForStage, getMissingRequiredDocuments } from '@/lib/required-documents-config';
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

  const requiredCategories = useMemo(
    () => getRequiredDocumentsForStage(currentStage),
    [currentStage]
  );

  // Map required categories to actual documents
  const checklistItems = useMemo(() => {
    return requiredCategories.map(category => {
      const doc = documents.find(d => d.category === category);
      const hasDocument = !!doc;
      const isViewed = doc ? (isConsulted(doc.id || doc.name || '') || doc.uploadedBy === currentUserId) : false;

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
    <Card className={cn('bg-slate-50/50 border-slate-200 shadow-sm overflow-hidden', className)}>
      <div className="px-4 py-3 border-b bg-white/50 flex items-center justify-between">
        <h3 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
          {isComplete ? (
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          ) : (
            <Clock className="h-4 w-4 text-orange-500" />
          )}
          Documents requis pour cette étape
        </h3>
        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
          {completedCount}/{checklistItems.length}
        </span>
      </div>

      <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {checklistItems.map((item) => (
          <div
            key={item.category}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-md border text-xs transition-all',
              item.status === 'completed' && 'bg-green-50/50 border-green-100 text-green-700',
              item.status === 'pending' && 'bg-orange-50/50 border-orange-100 text-orange-700',
              item.status === 'missing' && 'bg-red-50/50 border-red-100 text-red-700'
            )}
          >
            {item.status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
            {item.status === 'pending' && <Clock className="h-3.5 w-3.5 shrink-0" />}
            {item.status === 'missing' && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
            
            <span className="font-medium truncate flex-1" title={item.category}>
              {item.category}
            </span>
            
            <span className="opacity-70 font-bold uppercase text-[10px]">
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
