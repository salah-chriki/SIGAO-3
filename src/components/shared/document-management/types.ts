import type { Document, Project, User } from '@/lib/types';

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
}