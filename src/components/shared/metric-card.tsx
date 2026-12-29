import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * One figure with a quiet label. Neutral by default: a figure is not good or bad news by itself; `alert` tones the
 * icon only. `prominent` is for the page's main figure (one per row).
 */
export function MetricCard({
  title,
  value,
  icon: Icon,
  description,
  alert = false,
  prominent = false,
  children,
}: {
  title: string;
  value: string | number;
  icon: LucideIcon;
  description?: string;
  alert?: boolean;
  prominent?: boolean;
  /** Under the description, e.g. a DottedChart */
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-1 sm:pb-1">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon
          className={cn('size-4 shrink-0', alert ? 'text-warning-text' : 'text-muted-foreground')}
          aria-hidden="true"
        />
      </CardHeader>
      <CardContent>
        <div className={cn('font-semibold tabular-nums tracking-tight', prominent ? 'text-3xl' : 'text-2xl')}>
          {value}
        </div>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
        {children && <div className="mt-3">{children}</div>}
      </CardContent>
    </Card>
  );
}
