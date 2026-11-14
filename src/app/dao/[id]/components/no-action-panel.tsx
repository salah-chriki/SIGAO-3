'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { CalendarClock, CheckCircle2, FolderOpen, Hourglass, ListTodo } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import type { Market, Project, ProjectStage, User, UserRole } from '@/lib/types';
import { PROJECT_STAGES, STAGES, STAGE_DISPLAY_NAMES, isClosedUnsuccessful } from '@/lib/organization';
import { getRoleFullName } from '@/lib/role-labels';
import { currentOwners } from './dao-status-strip';
import type { DaoTab } from './dao-tabs';
import { actionLabel } from '@/lib/history-labels';
import { formatDateTime } from '@/lib/formatDateTime';

/**
 * Where each role acts in the workflow (which ends at contractualisation), in stage order: the same steps as the
 * inbox rules (lib/task-inbox rulesFor), worded as what the user will be asked to do.
 */
const ROLE_STEPS: Partial<Record<UserRole, { stage: ProjectStage; action: string }[]>> = {
  ST: [
    { stage: PROJECT_STAGES.ELABORATION, action: 'élaborer le DAO et le soumettre' },
    { stage: PROJECT_STAGES.CONTRACTING, action: 'signer le(s) marché(s) (signature technique)' },
  ],
  SM: [
    { stage: PROJECT_STAGES.VALIDATION_SM, action: 'valider le DAO et le transmettre au CE' },
    { stage: PROJECT_STAGES.READY_FOR_PUBLICATION, action: 'signer, publier et transmettre l’appel d’offres' },
    { stage: PROJECT_STAGES.TENDERING, action: 'clôturer l’appel d’offres' },
    { stage: PROJECT_STAGES.AWARDING, action: 'attribuer les lots' },
    { stage: PROJECT_STAGES.CONTRACTING, action: 'conduire la contractualisation des marchés' },
  ],
  CE: [{ stage: PROJECT_STAGES.VALIDATION_CE, action: 'examiner et valider le DAO' }],
  SB: [
    { stage: PROJECT_STAGES.VALIDATION_ESTIMATION_SB, action: 'valider l’estimation' },
    { stage: PROJECT_STAGES.CONTRACTING, action: 'approuver l’engagement budgétaire des marchés' },
  ],
};

/** The user's next step on this dossier after the current stage, or null when the workflow has nothing more for them */
export function nextInterventionFor(role: UserRole | undefined, stage: ProjectStage | undefined) {
  if (!role || !stage) return null;
  const at = STAGES.indexOf(stage);
  return (ROLE_STEPS[role] ?? []).find(step => STAGES.indexOf(step.stage) > at) ?? null;
}

/** At contracting, the markets on which the role's own step is still to come (the SB, until the ST and SM are done) */
const PENDING_AT_CONTRACTING: Partial<Record<UserRole, (market: Market) => boolean>> = {
  ST: market => !market.contract?.signedByST,
  SB: market => !market.contract?.budgetApproved,
};

/** The role's step at this very stage when it is still to come: the SB at contracting, before the markets reach it */
function laterAtThisStage(role: UserRole | undefined, project: Project) {
  if (!role || project.stage !== PROJECT_STAGES.CONTRACTING) return null;
  const pending = PENDING_AT_CONTRACTING[role];
  const markets = (project.markets ?? []).filter(m => m.stage === PROJECT_STAGES.CONTRACTING);
  if (!pending || !markets.some(pending)) return null;
  return (ROLE_STEPS[role] ?? []).find(step => step.stage === PROJECT_STAGES.CONTRACTING) ?? null;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The user's own latest recorded action on the dossier: right after a decision, the confirmation that it is recorded */
export function lastOwnAction(project: Project, userId: string | undefined) {
  if (!userId) return null;
  const mine = (project.history ?? []).filter(event => event.userId === userId);
  if (mine.length === 0) return null;
  const time = (event: (typeof mine)[number]) => new Date(event.timestamp).getTime();
  return mine.reduce((latest, event) => (time(event) > time(latest) ? event : latest));
}

/**
 * The "Action" tab when the user has nothing to do on the dossier at this stage. Three short answers: nothing is
 * expected of you now; the dossier waits on whom, for what; when you will be needed next (or that you won't be).
 * Then the two tabs still useful while waiting.
 */
export function NoActionPanel({
  project,
  user,
  onOpenTab,
}: {
  project: Project;
  user?: Pick<User, 'role'> & Partial<Pick<User, 'id'>>;
  onOpenTab?: (tab: DaoTab) => void;
}) {
  const owners = useMemo(() => currentOwners(project), [project]);
  const closed = project.stage === PROJECT_STAGES.CLOSED;
  const unsuccessful = closed && isClosedUnsuccessful(project.history);
  const role = user?.role as UserRole | undefined;
  const next = closed ? null : nextInterventionFor(role, project.stage);
  const sameStage = closed ? null : laterAtThisStage(role, project);
  const lastMine = useMemo(() => lastOwnAction(project, user?.id), [project, user?.id]);

  return (
    <section
      aria-labelledby="no-action-heading"
      className="flex flex-col items-start gap-4 rounded-lg border bg-card p-4 sm:flex-row sm:p-6"
    >
      <span className="rounded-full bg-muted p-3" aria-hidden="true">
        {closed ? (
          <CheckCircle2 className="h-6 w-6 text-success" />
        ) : (
          <Hourglass className="h-6 w-6 text-muted-foreground" />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-4">
        <div className="space-y-1">
          <StatusBadge tone={closed ? (unsuccessful ? 'warning' : 'success') : 'neutral'} icon={null}>
            {closed ? (unsuccessful ? 'Infructueux' : 'Clôturé') : 'Aucune action pour vous'}
          </StatusBadge>
          <h3 id="no-action-heading" className="pt-2 text-xl font-semibold leading-tight">
            {closed
              ? unsuccessful
                ? 'Appel d’offres déclaré infructueux'
                : 'Dossier clôturé'
              : 'Rien à faire pour vous à cette étape'}
          </h3>
          {closed && (
            <p className="text-sm text-muted-foreground">
              {unsuccessful
                ? 'Le dossier a été clôturé sans attribution. Plus aucune action n’est attendue.'
                : 'Plus aucune action n’est attendue sur ce dossier.'}
            </p>
          )}
        </div>

        {lastMine && (
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0 self-center text-success" aria-hidden="true" />
            <span className="font-semibold">Votre dernière action :</span>
            <span>
              {actionLabel(lastMine.action)}, le{' '}
              {formatDateTime(lastMine.actionDate ?? lastMine.timestamp, 'd MMMM yyyy', !lastMine.actionDate)}
            </span>
          </p>
        )}

        {!closed && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <dt className="font-semibold">En ce moment</dt>
              {owners.length > 0 ? (
                owners.map(owner => (
                  <dd key={`${owner.role}:${owner.action}`} className="text-muted-foreground">
                    <span className="font-medium text-foreground">{getRoleFullName(owner.role)}</span> :{' '}
                    {lowerFirst(owner.action)}.
                  </dd>
                ))
              ) : (
                <dd className="text-muted-foreground">Aucune action n’est en attente pour le moment.</dd>
              )}
            </div>
            {role && (
              <div className="space-y-1">
                <dt className="font-semibold">Votre prochaine intervention</dt>
                <dd className="text-muted-foreground">
                  {sameStage ? (
                    <>Plus tard à cette étape : {sameStage.action}. Vous serez notifié quand ce sera à vous.</>
                  ) : next ? (
                    <>
                      À l’étape{' '}
                      <span className="font-medium text-foreground">« {STAGE_DISPLAY_NAMES[next.stage]} »</span> :{' '}
                      {next.action}. Vous serez notifié quand ce sera à vous.
                    </>
                  ) : (
                    'Aucune autre intervention n’est prévue pour vous sur ce dossier.'
                  )}
                </dd>
              </div>
            )}
          </dl>
        )}

        {onOpenTab && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenTab('dao')}>
              <FolderOpen aria-hidden="true" />
              Consulter le dossier
            </Button>
            <Button variant="outline" size="sm" onClick={() => onOpenTab('timeline')}>
              <CalendarClock aria-hidden="true" />
              Voir l’échéancier
            </Button>
            {/* Back to the task list, for the next dossier of a batch (roles that have tasks in the workflow) */}
            {role && ROLE_STEPS[role] && (
              <Button asChild variant="link" size="sm">
                <Link href="/dashboard">
                  <ListTodo aria-hidden="true" />
                  Mes autres tâches
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
