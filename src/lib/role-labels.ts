import type { UserRole } from '@/lib/types';
import { CE_FULL_NAME } from '@/lib/organization';

/** Short label: the abbreviation the business uses (ST, SM…), full words for the admin roles. */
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

/** The role spelled out, for a sentence or a tooltip: "Service des marchés". */
export const ROLE_FULL_NAMES: Record<UserRole, string> = {
  Admin: 'Administrateur',
  FunctionalAdmin: 'Administrateur fonctionnel',
  Consultant: 'Consultant',
  ST: 'Service technique',
  SM: 'Service des marchés',
  CE: CE_FULL_NAME,
  SOR: 'Service ordonnateur',
  TP: 'Trésorier payeur',
  SB: 'Service budget',
};

export function getRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] ?? role;
}

export function getRoleFullName(role: UserRole): string {
  return ROLE_FULL_NAMES[role] ?? role;
}
