import type { UserRole } from '@/lib/types';

export type Notification = {
  id?: string;
  userId?: string;
  userRole?: UserRole;
  actorId: string;
  actorName?: string;
  actorRole?: UserRole;
  projectId: string;
  projectName?: string;
  message: string;
  isRead?: boolean;
  createdAt?: Date | string;
  /** The dossier's stage now (sent by GET my-notifications) */
  projectStage?: string;
  /** An action was recorded on the dossier after this notification: the task it announced may be done already */
  projectChangedSince?: boolean;
};
