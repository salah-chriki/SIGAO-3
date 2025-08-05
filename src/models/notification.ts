
import type { UserRole } from "@/types/enums";

export type Notification = {
  id: string;
  userId: string; // The ID of the user who should receive the notification
  actorId: string,
  actorName?: string; // The name of the user who performed the action
  actorRole?: UserRole;
  projectId: string;
  projectName: string;
  message: string;
  isRead: boolean;
  createdAt: Date | string;
};
