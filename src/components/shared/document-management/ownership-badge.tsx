'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { User, UserX, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDocumentOwnership } from '@/lib/document-ownership-context';
import type { Document } from '@/lib/types';

/**
 * Props for the OwnershipBadge component
 */
export interface OwnershipBadgeProps {
  /** The document to display ownership information for */
  document: Document;
  /** Display variant - compact shows minimal info, detailed shows full owner info */
  variant?: 'compact' | 'detailed';
  /** Additional CSS classes */
  className?: string;
}

/**
 * Component to display document ownership information with visual indicators
 *
 * Features:
 * - Shows "Votre" badge for documents owned by current user
 * - Displays owner name and email for documents owned by others
 * - Handles orphaned documents (null ownership) with appropriate indicators
 * - Supports compact and detailed display variants
 * - Admin users get special crown indicator
 */
export function OwnershipBadge({ document, variant = 'compact', className }: OwnershipBadgeProps) {
  const { currentUser, isAdmin } = useDocumentOwnership();

  // Determine ownership status
  const isOwner = document.uploadedBy === currentUser?.id;
  const hasOwner = Boolean(document.uploadedBy);
  const ownerInfo = document.uploadedByUser;

  // Handle orphaned documents (no owner)
  if (!hasOwner) {
    return (
      <Badge
        variant="outline"
        className={cn('text-muted-foreground border-border bg-muted-subtle', 'flex items-center gap-1', className)}
        aria-label="Document sans propriétaire"
      >
        <UserX className="h-3 w-3" aria-hidden="true" />
        {variant === 'detailed' ? 'No Owner' : 'Orphaned'}
      </Badge>
    );
  }

  // Handle documents owned by current user
  if (isOwner) {
    return (
      <Badge
        variant="success"
        className={cn(
          'flex items-center gap-1',
          isAdmin && 'bg-warning-subtle text-warning-text border-warning-border hover:bg-warning-subtle',
          className
        )}
        aria-label="Document que vous possédez"
      >
        {isAdmin ? <Crown className="h-3 w-3" aria-hidden="true" /> : <User className="h-3 w-3" aria-hidden="true" />}
        Votre
        {isAdmin && variant === 'detailed' && <span className="text-xs">(Admin)</span>}
      </Badge>
    );
  }

  // Handle documents owned by other users
  // The owner's name: uploadedByUser when present, else the uploaderName the API sends
  let displayName = 'Unknown User';
  let displayRole = '';
  const displayEmail = ownerInfo?.email;

  if (ownerInfo?.name) {
    // If we have the name directly, use it
    displayName = ownerInfo.name;
    // Also get role if available
    if (ownerInfo.role) {
      displayRole = ownerInfo.role;
    }
  } else if (document.uploaderName) {
    // The API sends the uploader's name with each document (DocumentMapper: UploaderName); the page no longer loads
    // every user of the scope to look it up
    displayName = document.uploaderName;
  }

  // Format display name with role if both are available
  const fullDisplayName = displayRole ? `${displayName} (${displayRole})` : displayName;

  if (variant === 'compact') {
    return (
      <Badge
        variant="secondary"
        className={cn('flex items-center gap-1 max-w-32', className)}
        title={displayEmail ? `${fullDisplayName} (${displayEmail})` : fullDisplayName}
        aria-label={`Document possédé par ${fullDisplayName}`}
      >
        <User className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
        <span className="truncate">{fullDisplayName}</span>
      </Badge>
    );
  }

  // Detailed variant
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <Badge
        variant="secondary"
        className="flex items-center gap-1 w-fit"
        aria-label={`Document possédé par ${fullDisplayName}`}
      >
        <User className="h-3 w-3" aria-hidden="true" />
        <span>{fullDisplayName}</span>
      </Badge>
      {displayEmail && (
        <span
          className="text-xs text-muted-foreground truncate max-w-48"
          title={displayEmail}
          aria-label={`Email du propriétaire: ${displayEmail}`}
        >
          {displayEmail}
        </span>
      )}
    </div>
  );
}

/**
 * Hook to get ownership display information for a document
 * Useful for components that need ownership data without rendering the badge
 */
export function useOwnershipInfo(document: Document) {
  const { currentUser, isAdmin } = useDocumentOwnership();

  const isOwner = document.uploadedBy === currentUser?.id;
  const hasOwner = Boolean(document.uploadedBy);
  const ownerInfo = document.uploadedByUser;

  // The owner's name: uploadedByUser when present, else the uploaderName the API sends
  let displayName = 'Utilisateur inconnu';
  let displayRole = '';

  if (isOwner) {
    displayName = 'Votre';
  } else if (ownerInfo?.name) {
    // If we have the name directly, use it
    displayName = ownerInfo.name;
    // Also get role if available
    if (ownerInfo.role) {
      displayRole = ownerInfo.role;
    }
  } else if (document.uploaderName) {
    displayName = document.uploaderName;
  }

  // Format display name with role if both are available
  const fullDisplayName = displayRole ? `${displayName} (${displayRole})` : displayName;

  return {
    isOwner,
    hasOwner,
    isAdmin,
    ownerInfo,
    displayName: fullDisplayName,
    displayEmail: ownerInfo?.email,
    isOrphaned: !hasOwner,
  };
}
