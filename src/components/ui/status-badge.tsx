import * as React from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Info, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PROJECT_STAGES, STAGE_DISPLAY_NAMES } from '@/lib/organization';
import type { ProjectStage } from '@/lib/types';

export type StatusTone = 'neutral' | 'info' | 'pending' | 'success' | 'warning' | 'danger';

// Tinted background + dark text keeps every tone at 4.5:1 or more (WCAG 1.4.3); the icon and the text carry the
// meaning, never the colour alone (WCAG 1.4.1).
const toneStyles: Record<StatusTone, { className: string; icon: LucideIcon }> = {
  neutral: { className: 'border-border bg-muted text-foreground', icon: CircleDashed },
  info: { className: 'border-primary/30 bg-primary/5 text-primary', icon: Info },
  pending: { className: 'border-warning/40 bg-warning/10 text-warning-text', icon: Clock },
  success: { className: 'border-success/30 bg-success/5 text-success', icon: CheckCircle2 },
  warning: { className: 'border-warning/40 bg-warning/10 text-warning-text', icon: AlertTriangle },
  danger: { className: 'border-destructive/30 bg-destructive/10 text-destructive', icon: XCircle },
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
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-sm font-medium',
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

const stageTones: Record<ProjectStage, StatusTone> = {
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
export function StageBadge({ stage, className }: { stage: ProjectStage | undefined; className?: string }) {
  if (!stage) return null;
  return (
    <StatusBadge tone={stageTones[stage] ?? 'neutral'} className={className}>
      {STAGE_DISPLAY_NAMES[stage] ?? stage}
    </StatusBadge>
  );
}
