
import type { UserRole } from "@/lib/types";

export interface User {
  id: string;
  fullName: string;
  email: string;
  password: string
  role: UserRole;
  directionId?: string;
  divisionId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
