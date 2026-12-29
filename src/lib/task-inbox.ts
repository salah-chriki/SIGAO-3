/**
 * "Mes tâches": the dossiers waiting for an action from a given role, computed from the project list.
 *
 * The per-role rules are the ones the role dashboards already used to pick their "à traiter" cards (st-, sb-, ce-,
 * sor-, tp-dashboard) and the ones the admin pending-actions widget used, gathered here so the inbox, the
 * dashboards and the admin queue agree. Pure functions: no store, no React.
 */
import { differenceInCalendarDays } from 'date-fns';
import type { Market, Project, ProjectStage, User, UserRole } from '@/lib/types';
import { HISTORY_ACTIONS, PROJECT_STAGES } from '@/lib/organization';
import { type Hold, type HoldLevel, LEVEL_RANK, isHeldBy } from '@/lib/follow-up';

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
  /**
   * Since when the task waits: the start of the holder's current wait (API follow-up), or, when the follow-up is not
   * there, the dossier's latest recorded event. Undefined when neither is known.
   */
  since?: Date;
  /** How long it has waited, in `waitUnit` */
  waitingDays?: number;
  /**
   * `working`: working days from the API's follow-up (weekends and holidays excluded), the unit of every wait in
   * SIGAO. `calendar`: days since the latest event, only when the follow-up did not load.
   */
  waitUnit?: 'working' | 'calendar';
  /**
   * The wait against the stage's thresholds, as the API judges it for the list, the dossier page and the alerts
   * (Dans les délais / Attente longue / Bloqué). Undefined without the follow-up: the browser never judges a wait.
   */
  level?: HoldLevel;
}

type Rule = { role: UserRole; action: string; kind?: TaskKind; note?: string };

const toDate = (value: Date | string | undefined) => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/** Latest event date in the history (the action date when one was entered, else the time it was recorded). */
/**
 * Events that don't move the dossier: an author saving their own draft. They don't restart the waiting clock, or a
 * dossier would look fresh each time the ST touched it without anyone acting on it.
 */
const NOT_ACTIVITY: string[] = [HISTORY_ACTIONS.DAO_DRAFT_SAVED];

export function lastActivity(project: Project): Date | undefined {
  let latest: Date | undefined;
  for (const event of project.history ?? []) {
    if (NOT_ACTIVITY.includes(event.action)) continue;
    const d = toDate(event.actionDate) ?? toDate(event.timestamp);
    if (d && (!latest || d > latest)) latest = d;
  }
  return latest;
}

/** The most recent of these actions in the history, whatever order the history comes in (the API sends newest first). */
function latestOf(project: Project, actions: string[]) {
  let found: { action: string; at: number } | undefined;
  for (const event of project.history ?? []) {
    if (!actions.includes(event.action)) continue;
    const at = (toDate(event.actionDate) ?? toDate(event.timestamp))?.getTime() ?? 0;
    if (!found || at >= found.at) found = { action: event.action, at };
  }
  return found?.action;
}

function contractingMarkets(project: Project) {
  return (project.markets ?? []).filter(m => m.stage === PROJECT_STAGES.CONTRACTING);
}

/**
 * Whose turn it is on one contracting market: the ST signs (in parallel with the holder's signature, which the SM
 * records), the SM approves, then the SB engages the budget. The inbox, the tab's "à vous" dot and the role views'
 * Action panels all read these, so they never disagree. Mirrored by SIGAO-API Utilities/DaoFollowUp.cs.
 */
export const awaitsStSignature = (market: Market) =>
  market.stage === PROJECT_STAGES.CONTRACTING && !market.contract?.signedByST;

export const awaitsSbBudget = (market: Market) =>
  market.stage === PROJECT_STAGES.CONTRACTING &&
  !!market.contract?.signedByHolder &&
  !!market.contract?.signedByST &&
  !!market.contract?.marketApproved &&
  !market.contract?.budgetApproved;

/** From this awarded amount (MAD) the SM must put a visa on the market (contracting-actions.tsx). */
export const VISA_THRESHOLD = 1_000_000;

/** The market's awarded amount: sent by the slim lists, else the sum of its lots' awarded bids (full ProjectDto). */
function awardedAmount(market: Market): number {
  if (typeof market.awardedAmount === 'number') return market.awardedAmount;
  return (market.lots ?? []).reduce((sum, lot) => {
    const bid = lot.bids?.find(b => b.id === lot.awardedBidId);
    return sum + (typeof bid?.amount === 'number' ? bid.amount : 0);
  }, 0);
}

/**
 * The SM's next contracting step on a market, in the order of contracting-actions.tsx; undefined when the market
 * waits on someone else (the ST's signature, the SB's engagement) or has left contracting.
 */
export function smContractingStep(market: Market): string | undefined {
  const c = market.contract;
  if (!c?.signedByHolder) return 'Enregistrer la signature du titulaire';
  if (!c.signedByST) return undefined; // the ST signs
  if (!c.marketApproved) return 'Approuver le marché';
  if (!c.budgetApproved) return undefined; // the SB engages the budget
  const visaRequired = awardedAmount(market) >= VISA_THRESHOLD;
  if (visaRequired && !c.marketVisa) return 'Viser le marché';
  if (!c.approvalNotified) return 'Notifier l’approbation au titulaire';
  if (!c.prestataireSigned) return 'Confirmer la remise du marché au titulaire';
  if (!c.finalGuaranteeUrl) return 'Confirmer la caution définitive';
  return 'Notifier l’ordre de service';
}

/**
 * Every action pending on a project, for every role. A project can wait on several roles at once.
 * The workflow ends at contractualisation: execution, reception and liquidation give no task, except the SOR and TP
 * payment reviews, kept as they were.
 */
export function rulesFor(project: Project): Rule[] {
  const rules: Rule[] = [];
  const { stage, payment } = project;

  switch (stage) {
    case PROJECT_STAGES.ELABORATION:
      if (project.dao?.revisions && project.dao.revisions.length > 0) {
        rules.push({ role: 'ST', action: 'Corriger le DAO retourné', kind: 'correction' });
      } else {
        rules.push({ role: 'ST', action: 'Compléter et soumettre le brouillon', kind: 'draft' });
      }
      break;

    case PROJECT_STAGES.EXAMEN_SM:
      rules.push({ role: 'SM', action: 'Examiner le DAO' });
      break;

    case PROJECT_STAGES.VALIDATION_CE:
      rules.push({ role: 'CE', action: 'Examiner et valider le DAO' });
      break;

    case PROJECT_STAGES.VALIDATION_ESTIMATION_SB:
      rules.push({ role: 'SB', action: 'Valider l’estimation' });
      break;

    case PROJECT_STAGES.READY_FOR_PUBLICATION: {
      const sbVerdict = latestOf(project, [
        HISTORY_ACTIONS.DAO_ESTIMATION_VALIDATED_SB,
        HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB,
      ]);
      rules.push({
        role: 'SM',
        action: 'Signer, publier et transmettre l’appel d’offres',
        note: sbVerdict === HISTORY_ACTIONS.DAO_ESTIMATION_REJECTED_SB ? 'Réserve du SB sur l’estimation' : undefined,
      });
      break;
    }

    case PROJECT_STAGES.TENDERING:
      rules.push({ role: 'SM', action: 'Clôturer l’appel d’offres et passer à l’attribution' });
      break;

    case PROJECT_STAGES.AWARDING:
      rules.push({ role: 'SM', action: 'Attribuer les lots' });
      break;

    case PROJECT_STAGES.CONTRACTING: {
      const markets = contractingMarkets(project);
      // Legacy single-contract projects (project.contract) and per-market contracts
      // Legacy single contract: no holder signature recorded on it, the ST signs as before
      if (markets.some(awaitsStSignature) || (project.contract && !project.contract.signedByST)) {
        const several = markets.filter(awaitsStSignature).length > 1;
        rules.push({ role: 'ST', action: `Signer ${several ? 'les contrats' : 'le contrat'} (signature technique)` });
      }
      if (markets.some(awaitsSbBudget)) {
        rules.push({ role: 'SB', action: 'Approuver l’engagement budgétaire' });
      }
      const smSteps = markets.map(smContractingStep).filter((step): step is string => !!step);
      if (smSteps.length > 0) {
        const distinct = [...new Set(smSteps)];
        rules.push({
          role: 'SM',
          action: distinct.length === 1 ? distinct[0] : 'Faire avancer la contractualisation des marchés',
          note:
            distinct.length > 1
              ? distinct.join(' · ')
              : smSteps.length > 1
                ? `${smSteps.length} marchés concernés`
                : undefined,
        });
      }
      break;
    }
  }

  // Payment reviews are keyed on the payment status, whatever the stage says
  if (payment?.status === 'En examen SOR') rules.push({ role: 'SOR', action: 'Examiner le dossier de paiement' });
  if (payment?.status === 'En examen TP') rules.push({ role: 'TP', action: 'Approuver et signer le paiement' });

  return rules;
}

/** The roles a project currently waits on, in rule order (no duplicates). */
export function rolesWaitedOn(project: Project): UserRole[] {
  return [...new Set(rulesFor(project).map(r => r.role))];
}

/**
 * The role's wait on this dossier, from the API's follow-up: its holds (or an outside party's whose step it records),
 * the worst one first, the legal bid window left out (nobody is late on it).
 */
export function holdOf(project: Project, role: string): Hold | undefined {
  return (project.followUp?.holders ?? [])
    .filter(hold => hold.kind !== 'legal' && isHeldBy(hold, role))
    .sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || b.workingDays - a.workingDays)[0];
}

function toTask(project: Project, rule: Rule, now: Date): InboxTask {
  const hold = holdOf(project, rule.role);
  const since = hold ? toDate(hold.since) : lastActivity(project);
  const wait: Pick<InboxTask, 'waitingDays' | 'waitUnit' | 'level'> = hold
    ? { waitingDays: hold.workingDays, waitUnit: 'working', level: hold.level }
    : since
      ? { waitingDays: Math.max(0, differenceInCalendarDays(now, since)), waitUnit: 'calendar' }
      : {};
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
    ...wait,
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

/** Corrections first (someone is blocked on them), drafts last, then « Bloqué », « Attente longue », then the longest wait. */
export function sortTasks(tasks: InboxTask[]) {
  const kindOrder: Record<TaskKind, number> = { correction: 0, action: 1, draft: 2 };
  const levelOrder = (t: InboxTask) => LEVEL_RANK[t.level ?? 'normal'];
  return [...tasks].sort(
    (a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind] ||
      levelOrder(a) - levelOrder(b) ||
      (b.waitingDays ?? -1) - (a.waitingDays ?? -1)
  );
}

/** « Attente longue » or « Bloqué »: the API's level, past the stage's thresholds in working days. */
export const isLongWait = (task: InboxTask) => task.level === 'warning' || task.level === 'critical';
