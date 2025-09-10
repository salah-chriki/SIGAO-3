
import type { UserRole } from "@/lib/types";

// Union type for notification targeting approaches
export type NotificationTargeting = {
  userRole: UserRole;
  directionId: string;
  divisionId?: string;
};

// Legacy targeting approach (for backward compatibility)
export type LegacyNotificationTargeting = {
  userId: string;
};

// Base notification data interface for creating notifications
export type NotificationData = {
  actorId: string;
  projectId: string;
  projectName: string;
  message: string;
} & (NotificationTargeting | LegacyNotificationTargeting);

// Type guards for notification targeting
export function isRoleBasedTargeting(data: NotificationData): data is {
  actorId: string;
  projectId: string;
  projectName: string;
  message: string;
} & NotificationTargeting {
  return data != null && typeof data === 'object' && !Array.isArray(data) && 'userRole' in data && 'directionId' in data;
}

export function isLegacyTargeting(data: NotificationData): data is {
  actorId: string;
  projectId: string;
  projectName: string;
  message: string;
} & LegacyNotificationTargeting {
  return data != null && typeof data === 'object' && !Array.isArray(data) && 'userId' in data;
}

// Existing notification model (unchanged for backward compatibility)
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
