/**
 * Document Management Components
 * 
 * This module exports all document management related components
 * for easy importing throughout the application.
 */

// Core components
export { DocumentActions } from './document-actions';
export { DocumentItem } from './document-item';
export { DocumentList } from './document-list';
export { DocumentFilters } from './document-filters';
export { ManagementHeader } from './management-header';
export { ActionButtons } from './action-buttons';

// New ownership components
export { OwnershipBadge, useOwnershipInfo } from './ownership-badge';
export { PermissionTooltip, usePermissionScenario, createPermissionTooltip } from './permission-tooltip';

// Loading and progress components
export { BulkOperationProgress, BulkOperationProgressCompact } from './bulk-operation-progress';
export { PermissionLoadingIndicator, PermissionValidationStatus } from './permission-loading-indicator';

// Enhanced components with ownership
export { DocumentItemWithOwnership } from './document-item-with-ownership';

// Hooks and utilities
export { useDocumentUtils } from './hooks';

// Loading hooks
export { usePermissionLoading, useBulkPermissionLoading } from '@/hooks/use-permission-loading';
export { useDocumentOperationsWithLoading, usePermissionValidation, useOptimisticDocumentOperations } from '@/hooks/use-document-operations-with-loading';

// Types
export type {
  ManagementMode,
  DocumentStats,
  DocumentStatus,
  ManagementContent,
  EditableDaoDocumentsProps,
  DocumentActionsProps,
  DocumentItemProps,
  DocumentListProps,
  OwnershipBadgeProps,
  DocumentFilterType,
  DocumentFiltersProps,
} from './types';

// Permission tooltip types
export type { PermissionTooltipProps, PermissionScenario } from './permission-tooltip';