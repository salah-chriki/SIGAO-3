import { useEffect, useState } from 'react';
import { checkReference } from '@/lib/data';

export type ReferenceCheck =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available' }
  | { status: 'taken'; usedBy?: string | null }
  | { status: 'error' };

/**
 * Checks, as the user types, that a DAO or market reference isn't already used (audit R17).
 * The server refuses a duplicate anyway (409); this tells the user before they confirm.
 * A failed check doesn't block the user: the server remains the guard.
 */
export function useReferenceCheck(kind: 'dao' | 'market', reference: string, excludeId?: string): ReferenceCheck {
  const [check, setCheck] = useState<ReferenceCheck>({ status: 'idle' });

  useEffect(() => {
    const value = reference.trim();
    if (!value) {
      setCheck({ status: 'idle' });
      return;
    }
    setCheck({ status: 'checking' });
    let cancelled = false;
    const timer = setTimeout(() => {
      checkReference(kind, value, excludeId)
        .then(r => {
          if (!cancelled) setCheck(r.available ? { status: 'available' } : { status: 'taken', usedBy: r.usedBy });
        })
        .catch(() => {
          if (!cancelled) setCheck({ status: 'error' });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [kind, reference, excludeId]);

  return check;
}

/** French message for a check, or null when there is nothing to say. */
export function referenceCheckMessage(check: ReferenceCheck, kind: 'dao' | 'market'): string | null {
  if (check.status === 'checking') return 'Vérification de la référence…';
  if (check.status === 'taken') {
    return kind === 'dao'
      ? `Cette référence est déjà utilisée${check.usedBy ? ` par le DAO « ${check.usedBy} »` : ''}. Choisissez-en une autre.`
      : 'Cette référence est déjà utilisée par un autre marché. Choisissez-en une autre.';
  }
  return null;
}
