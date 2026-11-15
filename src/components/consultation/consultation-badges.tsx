import { Badge, type BadgeProps } from '@/components/ui/badge';
import { PRIORITY_LABELS, STATUS_LABELS } from '@/lib/consultation-rules';

export { PRIORITY_LABELS, STATUS_LABELS };

const STATUS_VARIANTS: Record<string, BadgeProps['variant']> = {
  NOUVEAU: 'secondary',
  EN_ANALYSE: 'default',
  RETENU: 'success',
  HORS_PERIMETRE: 'outline',
  DOUBLON: 'outline',
  TRAITE: 'success',
};

const PRIORITY_VARIANTS: Record<string, BadgeProps['variant']> = {
  BLOQUANT: 'destructive',
  IMPORTANT: 'warning',
  SOUHAITABLE: 'secondary',
};

export function FeedbackStatusBadge({ status }: { status: string }) {
  return <Badge variant={STATUS_VARIANTS[status] ?? 'secondary'}>{STATUS_LABELS[status] ?? status}</Badge>;
}

export function PriorityBadge({ priority, reviewed }: { priority: string; reviewed?: boolean }) {
  return (
    <Badge
      variant={PRIORITY_VARIANTS[priority] ?? 'secondary'}
      title={reviewed ? 'Priorité fixée à l’examen' : 'Priorité indiquée par le participant'}
    >
      {PRIORITY_LABELS[priority] ?? priority}
      {reviewed && <span className="sr-only"> (priorité fixée à l’examen)</span>}
    </Badge>
  );
}
