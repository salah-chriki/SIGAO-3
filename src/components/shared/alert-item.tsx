'use client';

import { AlertTriangle, ArrowRight, Info, OctagonAlert, type LucideIcon } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Button } from '@/components/ui/button';
import { TransitionLink } from '@/components/shared/transition-link';
import { cn } from '@/lib/utils';
import { getRoleLabel } from '@/lib/role-labels';
import { CATEGORY_LABELS, SEVERITY_LABELS, waitingText, type Alert, type AlertSeverity } from '@/lib/alerts';

export const SEVERITY_STYLES: Record<AlertSeverity, { icon: LucideIcon; iconClass: string; rail: string; chip: string }> = {
  critical: {
    icon: OctagonAlert,
    iconClass: 'text-destructive',
    rail: 'border-l-destructive',
    chip: 'border-destructive-border bg-destructive-subtle text-destructive',
  },
  warning: {
    icon: AlertTriangle,
    iconClass: 'text-warning-text',
    rail: 'border-l-warning',
    chip: 'border-warning-border bg-warning-subtle text-warning-text',
  },
  info: {
    icon: Info,
    iconClass: 'text-primary-text',
    rail: 'border-l-primary',
    chip: 'border-primary-border bg-primary-subtle text-primary-text',
  },
};

const dueText = (alert: Alert) => {
  if (!alert.dueDate) return undefined;
  const date = format(parseISO(alert.dueDate), 'dd/MM/yyyy');
  return alert.category === 'overdue' ? `Prévu le ${date}` : `Échéance le ${date}`;
};

export interface AlertItemProps {
  alert: Alert;
  /** Popover: the whole row is the link, no button, two lines at most */
  compact?: boolean;
  /** Supervision: say who has to act */
  showActors?: boolean;
  onNavigate?: () => void;
}

/** One alert: what is wrong, on which dossier, since or until when, and the way to act on it. */
export function AlertItem({ alert, compact = false, showActors = false, onNavigate }: AlertItemProps) {
  const style = SEVERITY_STYLES[alert.severity];
  const Icon = style.icon;
  const meta = [
    !compact && CATEGORY_LABELS[alert.category],
    dueText(alert),
    waitingText(alert),
    showActors && alert.actorRoles.length > 0 && `À faire par : ${alert.actorRoles.map(getRoleLabel).join(', ')}`,
  ].filter(Boolean) as string[];

  const body = (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="text-sm font-medium text-foreground">
        <span className="sr-only">{SEVERITY_LABELS[alert.severity]} : </span>
        {alert.message}
      </p>
      <p className={cn('text-sm text-muted-foreground', compact ? 'line-clamp-1' : 'line-clamp-2')} title={alert.title}>
        {alert.reference && <span className="mr-2 font-mono text-foreground">{alert.reference}</span>}
        {alert.title}
      </p>
      {alert.detail && !compact && <p className="text-sm text-foreground">{alert.detail}</p>}
      {meta.length > 0 && <p className="text-xs text-muted-foreground">{meta.join(' · ')}</p>}
    </div>
  );

  if (compact) {
    return (
      <TransitionLink
        href={alert.href}
        onClick={onNavigate}
        className={cn('flex gap-3 border-b border-l-4 p-3 hover:bg-muted-subtle focus-visible:bg-muted-subtle', style.rail)}
      >
        <Icon className={cn('mt-1 size-4 shrink-0', style.iconClass)} aria-hidden="true" />
        {body}
      </TransitionLink>
    );
  }

  return (
    <div className={cn('flex flex-col gap-3 rounded-md border border-l-4 bg-card p-4 sm:flex-row sm:items-start', style.rail)}>
      <div className="flex min-w-0 flex-1 gap-3">
        <Icon className={cn('mt-1 size-5 shrink-0', style.iconClass)} aria-hidden="true" />
        {body}
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:ml-auto">
        <TransitionLink href={alert.href} onClick={onNavigate}>
          {alert.actionLabel}
          <ArrowRight aria-hidden="true" />
          <span className="sr-only"> : {alert.reference ?? alert.title}</span>
        </TransitionLink>
      </Button>
    </div>
  );
}
