import type { User, UserPermission, UserRole } from '@/lib/types';

export const ALL_USER_ROLES: UserRole[] = [
  'Admin',
  'FunctionalAdmin',
  'Consultant',
  'ST',
  'SM',
  'CE',
  'SOR',
  'TP',
  'SB',
];

// The API stores the difference with the role's defaults (UserPermissionService.SyncPermissionsForRoleAsync): every
// permission it knows must be listed here, or saving an account would revoke the ones this list leaves out.
export const MANAGEABLE_PERMISSIONS: UserPermission[] = ['ManageUsers', 'AccessAOHistory', 'ReviewFeedback'];

export const DEFAULT_PERMISSION_GRANTS: Record<UserPermission, boolean> = {
  ManageUsers: false,
  AccessAOHistory: true,
  ReviewFeedback: false,
};

function roleHasDefaultPermission(role: UserRole, permission: UserPermission): boolean {
  if (permission === 'ManageUsers') {
    return role === 'FunctionalAdmin';
  }

  // Reviewing the user consultation (SIGAO-API Models/Permissions.cs: FunctionalAdmin by default, Admin always)
  if (permission === 'ReviewFeedback') {
    return role === 'FunctionalAdmin' || role === 'Admin';
  }

  if (permission === 'AccessAOHistory' && role === 'FunctionalAdmin') {
    return false;
  }

  return DEFAULT_PERMISSION_GRANTS[permission];
}

export function hasUserPermission(user: User | null | undefined, permission: UserPermission): boolean {
  if (!user) {
    return false;
  }

  return Boolean(user.permissions?.includes(permission));
}

export function getPermissionGrantsForRole(
  role: UserRole,
  user?: Pick<User, 'permissions'> | null
): Record<UserPermission, boolean> {
  if (user) {
    return {
      ManageUsers: Boolean(user.permissions?.includes('ManageUsers')),
      AccessAOHistory: Boolean(user.permissions?.includes('AccessAOHistory')),
      ReviewFeedback: Boolean(user.permissions?.includes('ReviewFeedback')),
    };
  }

  return {
    ManageUsers: roleHasDefaultPermission(role, 'ManageUsers'),
    AccessAOHistory: roleHasDefaultPermission(role, 'AccessAOHistory'),
    ReviewFeedback: roleHasDefaultPermission(role, 'ReviewFeedback'),
  };
}

export function buildPermissionPayload(
  _role: UserRole,
  grants: Record<UserPermission, boolean>
): Pick<User, 'permissions'> {
  const permissions: UserPermission[] = [];

  MANAGEABLE_PERMISSIONS.forEach(permission => {
    const isGranted = grants[permission];

    if (isGranted) {
      permissions.push(permission);
    }
  });

  return {
    permissions,
  };
}
