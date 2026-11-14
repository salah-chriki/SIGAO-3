import type { Project, UserRole } from '@/lib/types';
import { HISTORY_ACTIONS } from '@/lib/organization';

/**
 * "Réponse aux remarques": what the author of a returned DAO says they changed when sending it back (C2 of the
 * workflow-friction review). No new field: it is the `details` of the resubmission's history entry, which the API
 * already stores, behind this prefix. The prefix also tells it apart from the sentences an old migration copied into
 * `details`, and reads as-is in the Historique tab.
 */
export const RESPONSE_PREFIX = 'Réponse aux remarques : ';

/** The `details` to record with a resubmission: the prefixed reply, or nothing when the user wrote none */
export function responseDetails(text: string | undefined): string | undefined {
  const trimmed = text?.trim();
  return trimmed ? `${RESPONSE_PREFIX}${trimmed}` : undefined;
}

export interface RemarkResponse {
  text: string;
  date: Date;
  userName?: string;
}

const RESUBMISSION: Record<'SM' | 'CE', { action: string; returnedBy: UserRole }> = {
  // The ST answers the Service Marché's return when it submits again
  SM: { action: HISTORY_ACTIONS.DAO_SUBMITTED_SM, returnedBy: 'SM' },
  // The Service Marché answers the CE's remarks when it transmits again
  CE: { action: HISTORY_ACTIONS.DAO_SENT_TO_CE, returnedBy: 'CE' },
};

/**
 * The reply the validator (`for`) receives with the dossier now on their desk: the latest resubmission to them, when
 * it follows a return of theirs and carries a reply. Null otherwise (first submission, or no reply written).
 */
export function latestRemarkResponse(project: Project, validator: 'SM' | 'CE'): RemarkResponse | null {
  const { action, returnedBy } = RESUBMISSION[validator];
  const time = (value: Date | string) => new Date(value).getTime();
  const submissions = (project.history ?? []).filter(event => event.action.split(' ')[0] === action);
  if (submissions.length === 0) return null;
  const latest = submissions.reduce((a, b) => (time(b.timestamp) > time(a.timestamp) ? b : a));
  const returnedBefore = (project.dao.revisions ?? []).some(
    revision => revision.from === returnedBy && time(revision.date) <= time(latest.timestamp)
  );
  const details = latest.details ?? '';
  if (!returnedBefore || !details.startsWith(RESPONSE_PREFIX)) return null;
  const text = details.slice(RESPONSE_PREFIX.length).trim();
  return text ? { text, date: new Date(latest.timestamp), userName: latest.userName } : null;
}
