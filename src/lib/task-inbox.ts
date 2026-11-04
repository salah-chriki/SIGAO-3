/**
 * "Mes tâches": the dossiers waiting for an action from a given role, computed from the project list.
 *
 * The per-role rules are the ones the role dashboards already used to pick their "à traiter" cards (st-, sb-, ce-,
 * sor-, tp-dashboard) and the ones the admin pending-actions widget used, gathered here so the inbox, the
 * dashboards and the admin queue agree. Pure functions: no store, no React.
 */
import { differenceInCalendarDays } from 'date-fns';
import type { Project, ProjectStage, User, UserRole } from '@/lib/types';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';

/** Above this many days without activity a task is flagged "Attente longue". A UI hint, not a legal deadline. */
export const LONG_WAIT_DAYS = 7;

export type TaskKind = 'action' | 'correction' | 'draft';

export interface InboxTask {
  /** Unique per project + action */
  id: string;
  projectId: string;
  reference?: string;
  title: string;
  directionId?: string;
  stage?: ProjectStage;
  /** What to do, as a verb phrase: "Valider l'estimation" */
  action: string;
  /** Who has to act */
  waitingFor: UserRole;
  /** `correction`: the dossier came back with remarks; `draft`: not submitted yet */
  kind: TaskKind;
  /** Extra context shown under the action, e.g. an SB reservation */
  note?: string;
  /** Date of the dossier's latest recorded event; undefined when the history is not loaded */
  since?: Date;
  waitingDays?: number;
}

type Rule = { role: UserRole; action: string; kind?: TaskKind; note?: string };

const toDate = (value: Date | string | undefined) => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/** Latest event date in the history (the action date when one was entered, else the time it was recorded). */
export function lastActivity(project: Project): Date | undefined {
  let latest: Date | undefined;
  for (const event of project.history ?? []) {
    const d = toDate(event.actionDate) ?? toDate(event.timestamp);
    if (d && (!latest || d > latest)) latest = d;
  }
  return latest;
}

const latestOf = (project: Project, actions: string[]) =>
  [...(project.history ?? [])].reverse().find(h => actions.includes(h.action))?.action;

function contractingMarkets(project: Project) {
  return (project.markets ?? []).filter(m => m.stage === PROJECT_STAGES.CONTRACTING);
}

/** Every action pending on a project, for every role. A project can wait on several roles at once. */
export function rulesFor(project: Project): Rule[] {
  const rules: Rule[] = [];
  const { stage, payment, execution } = project;

  switch (stage) {
    case PROJECT_STAGES.ELABORATION:
      if (project.dao?.revisions && project.dao.revisions.length > 0) {
        rules.push({ role: 'ST', action: 'Corriger le DAO retourné', kind: 'correction' });
      } else {
        rules.push({ role: 'ST', action: 'Compléter et soumettre le brouillon', kind: 'draft' });
      }
      break;

    case PROJECT_STAGES.VALIDATION_SM:
      rules.push({ role: 'SM', action: 'Valider le DAO' });
      break;

    case PROJECT_STAGES.VALIDATION_CE:
      rules.push({ role: 'CE', action: 'Examiner et valider le DAO' });
      break;

    case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
      rules.push({ role: 'SB', action: "Valider l'estimation" });
      break;

    case PROJECT_STAGES.READY_FOR_PUBLICATION: {
      const sbVerdict = latestOf(project, [
        HISTORY_ACTIONS.DAO_ESTIMATION_VALIDATED_SB,
        HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB,
      ]);
      rules.push({
        role: 'SM',
        action: "Transmettre, signer et publier l'appel d'offres",
        note: sbVerdict === HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB ? "Réserve du SB sur l'estimation" : undefined,
      });
      break;
    }

    case PROJECT_STAGES.CONTRACTING: {
      const markets = contractingMarkets(project);
      // Legacy single-contract projects (project.contract) and per-market contracts
      if (markets.some(m => !m.contract?.signedByST) || (project.contract && !project.contract.signedByST)) {
        rules.push({ role: 'ST', action: 'Signer le(s) contrat(s) (signature technique)' });
      }
      if (
        markets.some(
          m =>
            m.contract?.signedByHolder &&
            m.contract?.signedByST &&
            m.contract?.marketApproved &&
            !m.contract?.budgetApproved
        )
      ) {
        rules.push({ role: 'SB', action: "Approuver l'engagement budgétaire" });
      }
      break;
    }

    case PROJECT_STAGES.EXECUTION:
      if (execution?.status === 'En cours') {
        rules.push({ role: 'ST', action: 'Demander la réception des prestations' });
      }
      break;

    case PROJECT_STAGES.RECEPTION:
      if (!execution?.receptionCommission) {
        rules.push({ role: 'ST', action: 'Désigner la commission de réception' });
      } else if (!execution?.receptionReport) {
        rules.push({ role: 'ST', action: 'Valider la réception provisoire' });
      }
      break;

    case PROJECT_STAGES.LIQUIDATION:
      if (execution?.invoice?.url && !execution.invoice.isCertified) {
        rules.push({ role: 'ST', action: 'Certifier la facture' });
      }
      if (execution?.invoice?.isCertified && payment?.status === 'À traiter') {
        rules.push({ role: 'SM', action: 'Initier le dossier de paiement' });
      }
      if (
        (payment?.status === 'Rejeté par SOR' || payment?.status === 'Rejeté par TP') &&
        payment.correctionsSubmitted === false
      ) {
        rules.push({
          role: 'ST',
          action: 'Corriger le dossier de paiement',
          kind: 'correction',
          note: payment.status === 'Rejeté par SOR' ? payment.sorRemarks : payment.tpRemarks,
        });
      }
      if (payment?.status === 'Payé' && !execution?.finalReceptionDate) {
        rules.push({ role: 'ST', action: 'Prononcer la réception définitive' });
      }
      break;
  }

  // Payment reviews are keyed on the payment status, whatever the stage says
  if (payment?.status === 'En examen SOR') rules.push({ role: 'SOR', action: 'Examiner le dossier de paiement' });
  if (payment?.status === 'En examen TP') rules.push({ role: 'TP', action: 'Approuver et signer le paiement' });

  return rules;
}

function toTask(project: Project, rule: Rule, now: Date): InboxTask {
  const since = lastActivity(project);
  return {
    id: `${project.id}:${rule.role}:${rule.action}`,
    projectId: project.id ?? '',
    reference: project.dao?.reference,
    title: project.dao?.title || project.name || 'Sans titre',
    directionId: project.directionId,
    stage: project.stage,
    action: rule.action,
    waitingFor: rule.role,
    kind: rule.kind ?? 'action',
    note: rule.note,
    since,
    waitingDays: since ? Math.max(0, differenceInCalendarDays(now, since)) : undefined,
  };
}

/** Roles whose inbox is limited to their own direction (as their dashboards were). */
const DIRECTION_SCOPED_ROLES: UserRole[] = ['SOR', 'TP'];

/** The tasks waiting for this user's role, oldest first. */
export function getTasksForUser(projects: Project[], user: Pick<User, 'role' | 'directionId'>, now = new Date()) {
  const role = user.role as UserRole;
  const tasks: InboxTask[] = [];
  for (const project of projects) {
    if (project.stage === PROJECT_STAGES.CLOSED) continue;
    if (DIRECTION_SCOPED_ROLES.includes(role) && project.directionId !== user.directionId) continue;
    for (const rule of rulesFor(project)) {
      if (rule.role === role) tasks.push(toTask(project, rule, now));
    }
  }
  return sortTasks(tasks);
}

/** Every pending task, for every role: the supervision queue of Admin and Consultant. Drafts are left out. */
export function getAllPendingTasks(projects: Project[], now = new Date()) {
  const tasks: InboxTask[] = [];
  for (const project of projects) {
    if (project.stage === PROJECT_STAGES.CLOSED) continue;
    for (const rule of rulesFor(project)) {
      if (rule.kind !== 'draft') tasks.push(toTask(project, rule, now));
    }
  }
  return sortTasks(tasks);
}

/** Corrections first (someone is blocked on them), drafts last, then the longest wait first. */
export function sortTasks(tasks: InboxTask[]) {
  const kindOrder: Record<TaskKind, number> = { correction: 0, action: 1, draft: 2 };
  return [...tasks].sort(
    (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || (b.waitingDays ?? -1) - (a.waitingDays ?? -1)
  );
}

export const isLongWait = (task: InboxTask) => (task.waitingDays ?? 0) >= LONG_WAIT_DAYS;
