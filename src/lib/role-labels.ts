import type { UserRole } from '@/lib/types';

export const ROLE_LABELS: Record<UserRole, string> = {
  Admin: 'Administrateur',
  FunctionalAdmin: 'Administrateur fonctionnel',
  Consultant: 'Consultant',
  ST: 'ST',
  SM: 'SM',
  CE: 'CE',
  SOR: 'SOR',
  TP: 'TP',
  SB: 'SB',
};

export function getRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] ?? role;
}
