const DAO_LIST_PATH = '/daos';
/** Roles that have the "Appels d’offres" list (app/daos/page.tsx); the others work from their dashboard. */
const LIST_ROLES = ['Admin', 'ST', 'SM', 'Consultant'];

/** Where "back" leads for this user: the list when they have it, otherwise their dashboard (CE, SB, SOR, TP). */
export function daoHome(role?: string) {
  return role && LIST_ROLES.includes(role)
    ? { href: DAO_LIST_PATH, label: 'Appels d’offres', backLabel: 'Retour aux appels d’offres' }
    : { href: '/dashboard', label: 'Tableau de bord', backLabel: 'Retour au tableau de bord' };
}
