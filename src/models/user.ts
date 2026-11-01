import type { UserPermission, UserRole } from '@/lib/types';

export interface ProjectAccess {
  id?: string;
  userId?: string;
  directionId: string;
  divisionId?: string;
  permissions?: UserPermission[];
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  directionId?: string;
  directionAbbreviation?: string;
  divisionId?: string;
  divisionAbbreviation?: string;
  projectAccesses?: ProjectAccess[];
  permissions?: UserPermission[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
