/**
 * Local drafts of long forms, so nothing typed is lost to a session expiry, a closed tab or a crash.
 *
 * Stored in this browser only (localStorage), per user and per form, for DRAFT_TTL_DAYS. Never stores a field whose
 * name contains "password", and never files (File objects cannot be serialised; the restore banner says so).
 * Kept when a session expires (that is the point), removed when the user explicitly signs out, so the next
 * person on a shared workstation does not see them.
 */

const PREFIX = 'sigao:draft:';
export const DRAFT_TTL_DAYS = 7;
const TTL_MS = DRAFT_TTL_DAYS * 24 * 60 * 60 * 1000;

export interface StoredDraft<T> {
  /** Bumped when a form's shape changes, so an old draft is dropped rather than restored wrongly. */
  version: number;
  savedAt: number;
  value: T;
}

export const draftKey = (userId: string, formId: string) => `${PREFIX}${userId}:${formId}`;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // blocked storage (privacy mode, policy): drafts are simply off
  }
}

/** Removes every key whose name looks like a password, at any depth. */
export function stripSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripSecrets) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([k]) => !/password|motdepasse|mot_de_passe/i.test(k))
        .map(([k, v]) => [k, stripSecrets(v)])
    ) as T;
  }
  return value;
}

export function saveDraft<T>(userId: string, formId: string, value: T, version = 1, now = Date.now()) {
  const store = storage();
  if (!store) return false;
  const draft: StoredDraft<T> = { version, savedAt: now, value: stripSecrets(value) };
  try {
    store.setItem(draftKey(userId, formId), JSON.stringify(draft));
    return true;
  } catch {
    return false; // quota exceeded: keep working, just without a draft
  }
}

export function loadDraft<T>(userId: string, formId: string, version = 1, now = Date.now()): StoredDraft<T> | null {
  const store = storage();
  if (!store) return null;
  const key = draftKey(userId, formId);
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as StoredDraft<T>;
    if (draft.version !== version || now - draft.savedAt > TTL_MS) {
      store.removeItem(key);
      return null;
    }
    return draft;
  } catch {
    store.removeItem(key);
    return null;
  }
}

export function removeDraft(userId: string, formId: string) {
  try {
    storage()?.removeItem(draftKey(userId, formId));
  } catch {
    /* nothing to do */
  }
}

/** Every draft of this user (explicit sign-out), or of everyone when no user is given. Also drops expired ones. */
export function clearDrafts(userId?: string, now = Date.now()) {
  const store = storage();
  if (!store) return;
  const prefix = userId ? `${PREFIX}${userId}:` : PREFIX;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  for (const key of keys) {
    let expired = false;
    try {
      expired = now - (JSON.parse(store.getItem(key) ?? '{}') as StoredDraft<unknown>).savedAt > TTL_MS;
    } catch {
      expired = true;
    }
    if (key.startsWith(prefix) || expired) store.removeItem(key);
  }
}

/** Dates survive JSON as ISO strings; revive the ones a form expects back as Date. */
export function reviveDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value;
  if (typeof value !== 'string') return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}
