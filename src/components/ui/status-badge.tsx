import * as React from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Info, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { Priority, ProjectStage } from '@/lib/types';

export type StatusTone = 'neutral' | 'info' | 'pending' | 'success' | 'warning' | 'danger';

// Tinted background + dark text keeps every tone at 4.5:1 or more (WCAG 1.4.3); the icon and the text carry the
// meaning, never the colour alone (WCAG 1.4.1).
const toneStyles: Record<StatusTone, { className: string; icon: LucideIcon }> = {
  neutral: { className: 'border-border bg-muted text-foreground', icon: CircleDashed },
  info: { className: 'border-primary-border bg-primary-subtle text-primary-text', icon: Info },
  pending: { className: 'border-warning-border bg-warning-subtle text-warning-text', icon: Clock },
  success: { className: 'border-success-border bg-success-subtle text-success', icon: CheckCircle2 },
  warning: { className: 'border-warning-border bg-warning-subtle text-warning-text', icon: AlertTriangle },
  danger: { className: 'border-destructive-border bg-destructive-subtle text-destructive', icon: XCircle },
};

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: StatusTone;
  /** Replace the tone's default icon, or pass `null` for none. */
  icon?: LucideIcon | null;
  children: React.ReactNode;
}

/** A status shown as text + icon + colour. Use it for every workflow status so they all read the same way. */
export function StatusBadge({ tone = 'neutral', icon, className, children, ...props }: StatusBadgeProps) {
  const style = toneStyles[tone];
  const Icon = icon === undefined ? style.icon : icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-sm font-medium',
        style.className,
        className
      )}
      {...props}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** The one stage → tone map. Exported so non-badge displays (counters, kanban headers) use the same meaning. */
export const stageTones: Record<ProjectStage, StatusTone> = {
  [PROJECT_STAGES.ELABORATION]: 'neutral',
  [PROJECT_STAGES.VALIDATION_SM]: 'pending',
  [PROJECT_STAGES.VALIDATION_CE]: 'pending',
  [PROJECT_STAGES.VALIDATION_ESTIMATION_SB]: 'pending',
  [PROJECT_STAGES.READY_FOR_PUBLICATION]: 'info',
  [PROJECT_STAGES.TENDERING]: 'info',
  [PROJECT_STAGES.AWARDING]: 'info',
  [PROJECT_STAGES.CONTRACTING]: 'info',
  [PROJECT_STAGES.EXECUTION]: 'info',
  [PROJECT_STAGES.RECEPTION]: 'info',
  [PROJECT_STAGES.LIQUIDATION]: 'info',
  [PROJECT_STAGES.CLOSED]: 'success',
};

/** The stage of a DAO, with the same label and tone everywhere. */
export function StageBadge({
  stage,
  contracted = false,
  className,
}: {
  stage: ProjectStage | undefined;
  /** Every market has its ordre de service (lib/dao-follow-up isContracted): « Contractualisé », the circuit's end */
  contracted?: boolean;
  className?: string;
}) {
  if (!stage) return null;
  if (contracted)
    return (
      <StatusBadge tone="success" className={className}>
        Contractualisé
      </StatusBadge>
    );
  return (
    <StatusBadge tone={stageTones[stage] ?? 'neutral'} className={className}>
      {STAGE_DISPLAY_NAMES[stage] ?? stage}
    </StatusBadge>
  );
}

/** A user role (ST, SM, CE…): neutral, no icon — a role is a label, not a status. */
export function RoleBadge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <StatusBadge tone="neutral" icon={null} className={className}>
      {children}
    </StatusBadge>
  );
}

const priorityTones: Record<Priority, StatusTone> = { Élevée: 'warning', Moyenne: 'neutral', Faible: 'neutral' };

/** A project/DAO priority. High priority is a warning, not an error: nothing is wrong with the dossier. */
export function PriorityBadge({
  priority,
  className,
}: {
  priority: Priority | string | undefined;
  className?: string;
}) {
  if (!priority) return null;
  const tone = priorityTones[priority as Priority] ?? 'neutral';
  return (
    <StatusBadge tone={tone} icon={tone === 'warning' ? undefined : null} className={className}>
      {priority}
    </StatusBadge>
  );
}

/** Oui / Non, Actif / Inactif. */
export function YesNoBadge({
  value,
  yes = 'Oui',
  no = 'Non',
  className,
}: {
  value: boolean;
  yes?: string;
  no?: string;
  className?: string;
}) {
  return (
    <StatusBadge tone={value ? 'success' : 'neutral'} className={className}>
      {value ? yes : no}
    </StatusBadge>
  );
}
