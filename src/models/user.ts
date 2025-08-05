
import type { UserRole } from "@/types/enums";

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  directionId?: string;
  divisionId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
