
import type { UserRole } from "@/lib/types";

export interface ProjectAccess {
  id?: string;
  userId?: string;
  directionId: string;
  divisionId?: string;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  password: string
  role: UserRole;
  directionId?: string;
  divisionId?: string;
  projectAccesses?: ProjectAccess[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
