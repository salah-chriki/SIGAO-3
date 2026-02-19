/**
 * Role-based permission utilities for the SIGAO application
 * 
 * Consultant Role: Scoped read-only access
 * - Visibility limited to assigned directions/divisions (via projectAccesses)
 * - No write permissions under any circumstances
 */

import type { User } from '@/models/user';

/** Check if user is an Admin */
export function isUserAdmin(user: User | null): boolean {
    return user?.role === 'Admin';
}

/** Check if user is a Consultant */
export function isUserAuditor(user: User | null): boolean {
    return user?.role === 'Consultant';
}

/** Check if user has full system visibility (Admin only, NOT Consultant) */
export function hasFullVisibility(user: User | null): boolean {
    return isUserAdmin(user);
}

/** Check if user is in read-only mode (Consultant role) */
export function isReadOnlyUser(user: User | null): boolean {
    return isUserAuditor(user);
}

/** Check if user can perform write actions (NOT Consultant) */
export function canPerformWriteActions(user: User | null): boolean {
    return user !== null && !isUserAuditor(user);
}

/** Get display label for read-only users */
export function getReadOnlyLabel(user: User | null): string | null {
    if (isUserAuditor(user)) {
        return 'Lecture Seule';
    }
    return null;
}

/** Get role display name in French */
export function getRoleDisplayName(role: string): string {
    const roleNames: Record<string, string> = {
        'Admin': 'Administrateur',
        'Consultant': 'Consultant',
        'ST': 'Service Technique',
        'SM': 'Service Marchés',
        'CE': 'Contrôleur Engagement',
        'SOR': 'Service Ordonnancement',
        'TP': 'Trésorerie & Paiement',
        'SB': 'Service Budget',
    };
    return roleNames[role] || role;
}

/** Check if user has access to a specific direction and division */
export function hasDirectionalAccess(
    user: User | null,
    directionId: string,
    divisionId?: string
): boolean {
    if (!user) return false;
    if (isUserAdmin(user)) return true;

    // If user has projectAccesses, check them
    if (user.projectAccesses && user.projectAccesses.length > 0) {
        return user.projectAccesses.some(access => {
            const directionMatch = access.directionId === directionId;
            // If no divisionId provided, we're checking direction-level access only
            // If divisionId is provided, check exact match (with fallback for unscoped access entries)
            const divisionMatch = !divisionId || !access.divisionId || access.divisionId === divisionId;
            return directionMatch && divisionMatch;
        });
    }

    // Fallback to user's own direction/division (standard roles)
    const directionMatch = user.directionId === directionId;
    const divisionMatch = !divisionId || !user.divisionId || user.divisionId === divisionId;
    return directionMatch && divisionMatch;
}
