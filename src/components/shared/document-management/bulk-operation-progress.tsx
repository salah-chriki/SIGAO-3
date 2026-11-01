import React from 'react';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import type { BulkOperationLoadingState } from '@/hooks/use-permission-loading';

interface BulkOperationProgressProps {
  loadingState: BulkOperationLoadingState;
  className?: string;
}

/**
 * Component that displays progress for bulk document operations
 * Shows validation progress, operation progress, and results summary
 */
export function BulkOperationProgress({ loadingState, className }: BulkOperationProgressProps) {
  const {
    isValidatingPermissions,
    isPerformingBulkAction,
    actionType,
    totalDocuments,
    processedDocuments,
    failedDocuments,
    skippedDocuments,
  } = loadingState;

  // Don't render if no operation is in progress
  if (!isValidatingPermissions && !isPerformingBulkAction) {
    return null;
  }

  const progressPercentage = totalDocuments > 0 ? Math.round((processedDocuments / totalDocuments) * 100) : 0;

  const successfulDocuments = processedDocuments - failedDocuments.length;

  const getActionLabel = (action?: string) => {
    switch (action) {
      case 'delete':
        return 'Suppression';
      case 'download':
        return 'Téléchargement';
      case 'edit':
        return 'Modification';
      default:
        return 'Opération';
    }
  };

  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          {isValidatingPermissions && 'Validation des permissions en cours...'}
          {isPerformingBulkAction && `${getActionLabel(actionType)} en cours...`}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground">
            <span>
              {isValidatingPermissions && 'Vérification des permissions'}
              {isPerformingBulkAction && `${getActionLabel(actionType)} des documents`}
            </span>
            <span>
              {processedDocuments} / {totalDocuments}
            </span>
          </div>
          <Progress value={progressPercentage} className="h-2" />
        </div>

        {/* Status Badges */}
        {(isPerformingBulkAction || processedDocuments > 0) && (
          <div className="flex flex-wrap gap-2">
            {successfulDocuments > 0 && (
              <Badge variant="success" className="flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                {successfulDocuments} réussi{successfulDocuments > 1 ? 's' : ''}
              </Badge>
            )}
            {failedDocuments.length > 0 && (
              <Badge variant="destructive" className="flex items-center gap-1">
                <XCircle className="h-3 w-3" />
                {failedDocuments.length} échoué{failedDocuments.length > 1 ? 's' : ''}
              </Badge>
            )}
            {skippedDocuments.length > 0 && (
              <Badge variant="warning" className="flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                {skippedDocuments.length} ignoré{skippedDocuments.length > 1 ? 's' : ''}
              </Badge>
            )}
          </div>
        )}

        {/* Permission Validation Alert */}
        {isValidatingPermissions && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              Vérification des permissions pour {totalDocuments} document{totalDocuments > 1 ? 's' : ''}... Les
              documents pour lesquels vous n'avez pas les permissions nécessaires seront ignorés.
            </AlertDescription>
          </Alert>
        )}

        {/* Skipped Documents Alert */}
        {skippedDocuments.length > 0 && !isValidatingPermissions && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              {skippedDocuments.length} document{skippedDocuments.length > 1 ? 's ont été ignorés' : ' a été ignoré'}{' '}
              car vous n'avez pas les permissions nécessaires pour cette action.
            </AlertDescription>
          </Alert>
        )}

        {/* Failed Documents Alert */}
        {failedDocuments.length > 0 && (
          <Alert variant="destructive">
            <XCircle className="h-4 w-4" />
            <AlertDescription>
              {failedDocuments.length} document{failedDocuments.length > 1 ? 's ont échoué' : ' a échoué'} lors de
              l'opération. Veuillez réessayer individuellement.
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Compact version of the progress indicator for inline display
 */
export function BulkOperationProgressCompact({ loadingState, className }: BulkOperationProgressProps) {
  const { isValidatingPermissions, isPerformingBulkAction, actionType, totalDocuments, processedDocuments } =
    loadingState;

  if (!isValidatingPermissions && !isPerformingBulkAction) {
    return null;
  }

  const progressPercentage = totalDocuments > 0 ? Math.round((processedDocuments / totalDocuments) * 100) : 0;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <Loader2 className="h-4 w-4 animate-spin" />
      <span className="text-sm text-muted-foreground">
        {isValidatingPermissions && 'Validation...'}
        {isPerformingBulkAction && `${actionType}...`}
      </span>
      <Progress value={progressPercentage} className="h-1 w-20" />
      <span className="text-xs text-muted-foreground">
        {processedDocuments}/{totalDocuments}
      </span>
    </div>
  );
}
