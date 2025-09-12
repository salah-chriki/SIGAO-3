import type { Document, Project, User, DocumentPermissions } from '@/lib/types';

export type ManagementMode = 'overview' | 'add' | 'edit' | 'delete' | 'view';

export interface DocumentStats {
  total: number;
  uploaded: number;
  pending: number;
  drafts: number;
}

export interface DocumentStatus {
  status: 'uploaded' | 'pending' | 'draft';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  variant: 'default' | 'secondary' | 'outline' | 'destructive' | 'warning' | 'success' | 'accent';
}

export interface ManagementContent {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bgColor: string;
  showUploader: boolean;
  showDocumentList: boolean;
}

export interface EditableDaoDocumentsProps {
  project: Project;
  user: User;
  canEdit: boolean;
  title?: string;
}

export interface DocumentActionsProps {
  document: Document;
  managementMode: ManagementMode;
  permissions?: DocumentPermissions;
  showAdminWarnings?: boolean;
  loadingStates?: {
    isCheckingPermissions?: boolean;
    isPerformingAction?: boolean;
    actionType?: 'edit' | 'delete' | 'download' | 'view';
  };
  onView: (doc: Document) => void;
  onDownload: (doc: Document) => void;
  onEditMetadata: (doc: Document) => void;
  onUpdateFile: (doc: Document) => void;
  onDelete: (doc: Document) => void;
}

export interface DocumentItemProps {
  document: Document;
  managementMode: ManagementMode;
  onView: (doc: Document) => void;
  onDownload: (doc: Document) => void;
  onEditMetadata: (doc: Document) => void;
  onUpdateFile: (doc: Document) => void;
  onDelete: (doc: Document) => void;
}

export interface DocumentListProps {
  documents: Document[];
  managementMode: ManagementMode;
  stats: DocumentStats;
  onView: (doc: Document) => void;
  onDownload: (doc: Document) => void;
  onEditMetadata: (doc: Document) => void;
  onUpdateFile: (doc: Document) => void;
  onDelete: (doc: Document) => void;
  showFilters?: boolean;
  allDocuments?: Document[]; // For filter calculations when documents prop is already filtered
}

export interface OwnershipBadgeProps {
  document: Document;
  variant?: 'compact' | 'detailed';
  className?: string;
}

export type DocumentFilterType = 'all' | 'mine';

export interface DocumentFiltersProps {
  currentFilter: DocumentFilterType;
  onFilterChange: (filter: DocumentFilterType) => void;
  documents: Document[];
  className?: string;
}