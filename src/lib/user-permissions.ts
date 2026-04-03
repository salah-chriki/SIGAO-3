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

export const MANAGEABLE_PERMISSIONS: UserPermission[] = ['ManageUsers', 'AccessAOHistory'];

export const DEFAULT_PERMISSION_GRANTS: Record<UserPermission, boolean> = {
  ManageUsers: false,
  AccessAOHistory: true,
};

function roleHasDefaultPermission(role: UserRole, permission: UserPermission): boolean {
  if (permission === 'ManageUsers') {
    return role === 'FunctionalAdmin';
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
  user?: Pick<User, 'permissions'> | null,
): Record<UserPermission, boolean> {
  if (user) {
    return {
      ManageUsers: Boolean(user.permissions?.includes('ManageUsers')),
      AccessAOHistory: Boolean(user.permissions?.includes('AccessAOHistory')),
    };
  }

  return {
    ManageUsers: roleHasDefaultPermission(role, 'ManageUsers'),
    AccessAOHistory: roleHasDefaultPermission(role, 'AccessAOHistory'),
  };
}

export function buildPermissionPayload(
  _role: UserRole,
  grants: Record<UserPermission, boolean>,
): Pick<User, 'permissions'> {
  const permissions: UserPermission[] = [];

  MANAGEABLE_PERMISSIONS.forEach((permission) => {
    const isGranted = grants[permission];

    if (isGranted) {
      permissions.push(permission);
    }
  });

  return {
    permissions,
  };
}
