'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { DocumentRowsSkeleton, LoadingRegion } from '@/components/ui/loading-skeletons';

interface DocumentSkeletonProps {
  showUploader?: boolean;
  documentCount?: number;
}

/** Rows drawn at most: past a screenful more rows only lengthen the page the real list may not fill */
const MAX_ROWS = 8;

/**
 * The document list while it loads, inside the documents card (whose header is already on screen): the upload zone
 * in "add" mode, then one row per expected document.
 */
export function DocumentSkeleton({ showUploader = false, documentCount = 5 }: DocumentSkeletonProps) {
  return (
    <LoadingRegion label="Chargement des documents" className="space-y-6">
      {showUploader && (
        <div className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-12 w-full" />
        </div>
      )}
      <DocumentRowsSkeleton count={Math.min(Math.max(documentCount, 1), MAX_ROWS)} />
    </LoadingRegion>
  );
}
