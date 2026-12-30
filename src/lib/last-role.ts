import type { UserRole } from '@/lib/types';

// The role of the last session in this browser, only to draw the right placeholder while the session is checked: the
// role decides what the page is made of, and is known once the check answers. Never used to allow anything.
const KEY = 'sigao-last-role';

export function lastRole(): UserRole | undefined {
  try {
    return (localStorage.getItem(KEY) as UserRole | null) ?? undefined;
  } catch {
    return undefined;
  }
}

export function rememberRole(role: UserRole | undefined) {
  try {
    if (role) localStorage.setItem(KEY, role);
    else localStorage.removeItem(KEY);
  } catch {
    // storage refused (private window): the placeholder is the one every role shares
  }
}
