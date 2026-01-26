'use client';

import { useAuthStore } from '@/stores/auth-store';
import { isReadOnlyUser, canPerformWriteActions } from '@/lib/role-permissions';

/**
 * Hook to check if current user is in read-only mode (Auditor role)
 * @returns Boolean indicating if current user is read-only
 */
export function useIsReadOnly(): boolean {
    const { user } = useAuthStore();
    return isReadOnlyUser(user);
}

/**
 * Hook to check if current user can perform write actions
 * @returns Boolean indicating if current user can write (NOT Auditor)
 */
export function useCanWrite(): boolean {
    const { user } = useAuthStore();
    return canPerformWriteActions(user);
}
