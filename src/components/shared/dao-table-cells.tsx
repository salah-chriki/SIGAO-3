'use client';

import type { MouseEvent, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { EMPTY_CELL, TableRow } from '@/components/ui/table';
import { StatusBadge } from '@/components/ui/status-badge';
import { getRoleFullName, getRoleLabel } from '@/lib/role-labels';
import { formatDateTime } from '@/lib/formatDateTime';
import { lastActivity, rolesWaitedOn } from '@/lib/task-inbox';
import { isReturnedForCorrection, launchDaysLate } from '@/lib/dao-follow-up';
import { useLoadingStore } from '@/stores/loading-store';
import { differenceInCalendarDays } from 'date-fns';
import type { Project, ProjectStage, UserRole } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  type FollowUp,
  type Hold,
  formatDay,
  holdDuration,
  isRoleParty,
  thresholdText,
  LEVEL_LABELS,
} from '@/lib/follow-up';
import { actionLabel } from '@/lib/history-labels';

// The cells the DAO tables share (/daos, a project's DAOs, the DAO's markets), so a reference, a planned launch or
// « who it waits on » reads the same wherever a dossier is listed.

/** What a click inside a row must leave alone: the row's own controls, and dialogs or menus opened from it */
const INTERACTIVE =
  '[data-row-ignore], a, button, input, select, textarea, label, [role="dialog"], [role="menu"], [role="listbox"]';

/**
 * A row that opens `href` when clicked anywhere, like /daos always did. The row's title stays the real link, for the
 * keyboard and screen readers (a row is not focusable); the row lights up while that link has the focus. Clicks on
 * the row's own links and buttons, inside a dialog opened from it (a portal whose events still bubble through
 * React), or that end a text selection are left alone; Ctrl/⌘-click and the middle button open a new tab, like the
 * link itself would. The visible cue is a RowChevron in the row (row-link.tsx). `data-row-ignore` on a cell leaves it
 * out (one shared by several rows). Without an `href` (nothing to open) it is a plain row.
 */
export function LinkRow({
  href,
  className,
  children,
}: {
  href: string | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { startLoading } = useLoadingStore();
  if (!href) return <TableRow className={className}>{children}</TableRow>;
  const open = (event: MouseEvent<HTMLTableRowElement>, newTab: boolean) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target) || target.closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    if (newTab) {
      window.open(href, '_blank', 'noopener');
      return;
    }
    startLoading();
    router.push(href);
  };
  return (
    <TableRow
      className={cn('group row-surface cursor-pointer hover:bg-card', className)}
      onClick={event => open(event, event.ctrlKey || event.metaKey)}
      onAuxClick={event => event.button === 1 && open(event, true)}
    >
      {children}
    </TableRow>
  );
}

/**
 * A DAO, market or project reference: monospace, never wider than its column. A long one (some run past 40
 * characters) wraps onto a second line after a separator (« DAF-DRH-⏎507548 », never inside the number), else at
 * any character, and is cut after that line, the whole value on hover.
 */
export function Reference({ value, className }: { value?: string | null; className?: string }) {
  if (!value) return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  const parts = value.split(/(?<=[-/_.])/);
  return (
    <span className={cn('line-clamp-2 break-words font-mono', className)} title={value}>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && <wbr />}
        </span>
      ))}
    </span>
  );
}

/**
 * A DAO's planned launch, and how many days late it is while the AO is not launched yet (the API's rule, the /daos
 * « Lancement en retard » filter): text and icon, not colour alone.
 */
export function LaunchDate({
  stage,
  date,
  className,
}: {
  stage: ProjectStage | undefined;
  date: Date | string | null | undefined;
  className?: string;
}) {
  if (!date) return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  const late = launchDaysLate(stage, date);
  return (
    <div className={cn('flex flex-col items-start gap-1', className)}>
      <span className="whitespace-nowrap">{formatDateTime(date, 'dd/MM/yyyy', false)}</span>
      {late !== undefined && (
        <StatusBadge
          tone="warning"
          className="text-xs"
          title={`Lancement prévu dépassé de ${late} jour${late > 1 ? 's' : ''}, appel d’offres non lancé`}
        >
          En retard · {late} j
        </StatusBadge>
      )}
    </div>
  );
}

/**
 * Who the dossier waits on and since how long. `null` while the follow-up data loads, `undefined` when it is not
 * known (failed to load).
 */
export type Waiting =
  | {
      roles: UserRole[];
      /** the current user's role is one of them */
      mine: boolean;
      days?: number;
      /** back with the ST after remarks (« Corriger le DAO retourné ») */
      correction?: boolean;
    }
  | undefined
  | null;

/** The Waiting of one dossier, by the inbox rules (lib/task-inbox) the dashboards use */
export function waitingOf(project: Project, role: string | undefined, now: Date = new Date()): NonNullable<Waiting> {
  const roles = rolesWaitedOn(project);
  const since = lastActivity(project);
  return {
    roles,
    mine: !!role && roles.includes(role as UserRole),
    days: roles.length > 0 && since ? Math.max(0, differenceInCalendarDays(now, since)) : undefined,
    correction: isReturnedForCorrection(project.stage, project.dao?.revisions?.length ?? 0),
  };
}

/** « Chez » for a summary row without the API's follow-up: the roles the API says it waits on, since its latest activity */
export function waitingOfSummary(
  row: { waitingOn?: string[] | null; lastActivityAt?: string | null },
  role: string | undefined,
  now: Date = new Date()
): NonNullable<Waiting> {
  const roles = (row.waitingOn ?? []) as UserRole[];
  const since = row.lastActivityAt ? new Date(row.lastActivityAt) : null;
  return {
    roles,
    mine: !!role && roles.includes(role as UserRole),
    days: roles.length > 0 && since ? Math.max(0, differenceInCalendarDays(now, since)) : undefined,
    correction: false,
  };
}

/**
 * « En attente de »: « Vous » in the primary colour when it is the user's turn (the dossiers to act on stand out from
 * those waiting on another service), the role codes otherwise (full name on hover and for screen readers), then
 * since when. Used only where the API's follow-up is missing (HolderCell otherwise): it says how long, in calendar
 * days, and never judges the wait (« Attente longue » is the API's level, against the stage's thresholds). A dossier
 * returned for correction says so.
 */
export function WaitingCell({ waiting }: { waiting: Waiting }) {
  if (waiting === null)
    return (
      <span className="text-muted-foreground" aria-label="Chargement">
        …
      </span>
    );
  if (!waiting || waiting.roles.length === 0) return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={waiting.mine ? 'font-semibold text-primary-text' : undefined}>
        {waiting.mine
          ? 'Vous'
          : waiting.roles.map((role, i) => (
              <span key={role}>
                {i > 0 && ', '}
                <abbr title={getRoleFullName(role)} className="no-underline">
                  {getRoleLabel(role)}
                </abbr>
              </span>
            ))}
        {waiting.correction && <span className="font-normal text-muted-foreground"> · à corriger</span>}
      </span>
      {waiting.days !== undefined && (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {waiting.days === 0 ? 'depuis aujourd’hui' : `depuis ${waiting.days} jour${waiting.days > 1 ? 's' : ''}`}
        </span>
      )}
    </div>
  );
}

/**
 * One holder: « Vous » when it is the user's own turn, else the role code (full name on hover) or the outside party's
 * name; for an outside party, who records its step in SIGAO.
 */
function HolderName({ hold, role }: { hold: Hold; role?: string }) {
  const own = !!role && hold.party === role;
  const records = !!role && hold.recordedBy === role;
  const outside = !isRoleParty(hold.party) && hold.kind !== 'legal';
  return (
    <span className={own || records ? 'font-semibold text-primary-text' : undefined}>
      {own ? (
        'Vous'
      ) : isRoleParty(hold.party) ? (
        <abbr title={getRoleFullName(hold.party)} className="no-underline">
          {getRoleLabel(hold.party)}
        </abbr>
      ) : (
        hold.label
      )}
      {outside && hold.recordedBy && (
        <span className="font-normal text-muted-foreground"> · saisie {records ? 'par vous' : hold.recordedBy}</span>
      )}
      {hold.party === 'ST' && hold.step.startsWith('Corriger') && (
        <span className="font-normal text-muted-foreground"> · à corriger</span>
      )}
    </span>
  );
}

/**
 * « En attente de », from the API's follow-up (lib/follow-up): who really holds the dossier (an ONSSA service, an
 * outside party, or the legal bid window), since how many working days, and whether that is past the stage's
 * thresholds. « Vous » when it is the user's turn. The date the dossier arrived at its stage is on hover, marked
 * « reconstitué » when it was rebuilt from older history.
 */
export function HolderCell({ followUp, role }: { followUp: FollowUp; role?: string }) {
  if (followUp.finished || followUp.holders.length === 0)
    return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  const arrived = followUp.stageEnteredAt
    ? `Arrivé à cette étape le ${formatDay(followUp.stageEnteredAt)}${
        followUp.stageEnteredInferred ? ' (date déduite)' : followUp.stageEnteredReconstructed ? ' (reconstitué)' : ''
      }`
    : undefined;
  // the longest wait judges the dossier
  const longest = [...followUp.holders].sort((a, b) => b.workingDays - a.workingDays)[0];
  return (
    <div className="flex flex-col items-start gap-1" title={arrived}>
      <span>
        {/* one name per party: two markets waiting on the holder for different steps name it once */}
        {followUp.holders
          .filter((hold, i, all) => all.findIndex(h => h.party === hold.party) === i)
          .map((hold, i) => (
            <span key={`${hold.party}-${hold.step}`}>
              {i > 0 && ', '}
              <HolderName hold={hold} role={role} />
            </span>
          ))}
      </span>
      {longest.kind === 'legal' ? (
        <span className="whitespace-nowrap text-xs text-muted-foreground">{holdDuration(longest)}</span>
      ) : longest.level !== 'normal' ? (
        <div className="flex flex-wrap items-center gap-1" title={thresholdText(longest)}>
          <StatusBadge tone={longest.level === 'critical' ? 'danger' : 'warning'} icon={null} className="text-xs">
            {LEVEL_LABELS[longest.level]}
          </StatusBadge>
          <span className="text-xs text-muted-foreground">{holdDuration(longest)}</span>
        </div>
      ) : (
        <span className="whitespace-nowrap text-xs text-muted-foreground">{holdDuration(longest)}</span>
      )}
    </div>
  );
}

/** When the dossier reached its current stage (« reconstitué » when rebuilt from older history). */
export function ArrivalCell({ followUp }: { followUp?: FollowUp | null }) {
  if (!followUp?.stageEnteredAt || followUp.finished)
    return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  return (
    <span className="tabular-nums">
      {formatDay(followUp.stageEnteredAt)}
      {(followUp.stageEnteredInferred || followUp.stageEnteredReconstructed) && (
        <span className="block text-xs text-muted-foreground">
          {followUp.stageEnteredInferred ? 'date déduite' : 'reconstitué'}
        </span>
      )}
    </span>
  );
}

/** The latest recorded action: what, when, by which role. */
export function LastActionCell({
  action,
}: {
  action?: { action: string; at: string; userName?: string | null; role?: string | null } | null;
}) {
  if (!action) return <span className="text-muted-foreground">{EMPTY_CELL}</span>;
  return (
    <span className="block text-sm">
      <span className="line-clamp-2" title={actionLabel(action.action)}>
        {actionLabel(action.action)}
      </span>
      <span className="block text-xs text-muted-foreground">
        {formatDay(action.at)}
        {action.role ? ` · ${action.role}` : ''}
      </span>
    </span>
  );
}
