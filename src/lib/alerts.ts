/**
 * The alert centre (GET /api/alerts): what needs attention now on the dossiers in the user's scope. The API computes
 * every alert from the dossier's current state (SIGAO-API Utilities/AlertRules.cs), so an alert goes away on its own
 * once the dossier has moved on; nothing here decides what is an alert, only how to show it.
 */
import type { UserRole } from '@/lib/types';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory = 'action' | 'overdue' | 'deadline' | 'document' | 'workflow';

export type AlertType =
  | 'ACTION_PENDING'
  | 'DRAFT_PENDING'
  | 'LAUNCH_LATE'
  | 'LAUNCH_SOON'
  | 'MILESTONE_OVERDUE'
  | 'MILESTONE_SOON'
  | 'DOCUMENTS_MISSING'
  | 'DOCUMENT_EXPECTED'
  | 'DOCUMENTS_TO_READ'
  | 'NO_ACTOR'
  | 'CONTRACTING_WITHOUT_MARKET';

export interface Alert {
  id: string;
  type: AlertType;
  category: AlertCategory;
  severity: AlertSeverity;
  projectId: string;
  marketId?: string | null;
  reference?: string | null;
  /** The dossier's title */
  title: string;
  stage: string;
  directionId: string;
  /** What is wrong, one short sentence */
  message: string;
  detail?: string | null;
  /** The roles that can resolve it */
  actorRoles: UserRole[];
  /** The viewer is one of those who must act (false for supervision) */
  forMe: boolean;
  /** Where to act, and the button's label */
  href: string;
  actionLabel: string;
  dueDate?: string | null;
  /** Days late (overdue), days left (deadline) or days waiting (action) */
  days?: number | null;
  since?: string | null;
  /** « ouvrés » when `days` counts working days (waits since the dossier reached its holder) */
  dayUnit?: 'ouvrés' | 'calendaires' | null;
  /** Who really holds the dossier when it is not the role that records the step (Titulaire, Commission…) */
  holderLabel?: string | null;
  holderKind?: 'service' | 'outside' | 'legal' | null;
}

export interface AlertsResponse {
  generatedAt: string;
  alerts: Alert[];
  /** Every visible alert (not info), even when `alerts` was cut to ?top=N. Absent from an older API. */
  total?: number;
  criticalCount?: number;
}

/** The levels the alert centre shows: the API never sends an info-level alert to a viewer (AlertRules.ForViewer). */
export const SEVERITY_ORDER: AlertSeverity[] = ['critical', 'warning'];

export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critical: 'Critique',
  warning: 'À surveiller',
  info: 'Information',
};

/** Same order as the API's sort (AlertRules.ForViewer): late, blocked, coming up, to do, documents. */
export const CATEGORY_ORDER: AlertCategory[] = ['overdue', 'workflow', 'deadline', 'action', 'document'];

export const CATEGORY_LABELS: Record<AlertCategory, string> = {
  overdue: 'En retard',
  workflow: 'Blocages',
  action: 'Attentes longues',
  document: 'Documents',
  deadline: 'Échéances proches',
};

export const CATEGORY_DESCRIPTIONS: Record<AlertCategory, string> = {
  overdue: 'Lancement ou jalon de l’échéancier dépassé',
  workflow: 'Un dossier que personne ne peut faire avancer',
  action: 'Chez un service au-delà du seuil de l’étape',
  document: 'Pièce obligatoire manquante, attendue ou à lire',
  deadline: 'Lancement ou jalon dans les 7 prochains jours',
};

/** Roles that get the « Par étape » board of /daos besides the list */
export const BOARD_ROLES: UserRole[] = ['SM'];

/** Roles whose alerts are about every service, not their own turn */
export const SUPERVISION_ROLES: UserRole[] = ['Admin', 'Consultant'];

/** Roles the alert centre has nothing for: their steps are outside the app's workflow (payment). */
export const ROLES_WITHOUT_ALERTS: UserRole[] = ['SOR', 'TP'];

export const hasAlertCentre = (role: string | undefined): boolean =>
  !!role && !ROLES_WITHOUT_ALERTS.includes(role as UserRole);

/**
 * One count everywhere: the header's badge, the dashboard's « Alertes prioritaires », the panel and /alertes all count
 * the same list, the alerts the API sends this viewer (only late, blocked, due soon or anomalies: routine turns stay
 * in the inbox). Kept as a function so a stale info-level alert from an older API never counts.
 */
export function visibleAlerts(alerts: Alert[]): Alert[] {
  return alerts.filter(alert => alert.severity !== 'info');
}

export function countBy<K extends string>(alerts: Alert[], key: (a: Alert) => K): Record<K, number> {
  const counts = {} as Record<K, number>;
  for (const alert of alerts) counts[key(alert)] = (counts[key(alert)] ?? 0) + 1;
  return counts;
}

/** "il y a 3 jours" style wording for an action alert's wait, or nothing. */
export function waitingText(alert: Alert): string | undefined {
  if (alert.category !== 'action' || alert.days == null) return undefined;
  const holder = alert.holderLabel ? ` chez ${alert.holderLabel}` : '';
  if (alert.days === 0) return `Arrivé${holder} aujourd’hui`;
  // waits are counted in working days since the dossier reached its holder (SIGAO-API DossierHold)
  const unit = alert.dayUnit === 'ouvrés' ? `j. ouvré${alert.days > 1 ? 's' : ''}` : `jour${alert.days > 1 ? 's' : ''}`;
  return `En attente${holder} depuis ${alert.days} ${unit}`;
}
