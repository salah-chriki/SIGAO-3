import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = {
  primary: 'bg-primary text-primary-foreground',
  destructive: 'bg-destructive text-destructive-foreground',
  warning: 'bg-warning text-warning-foreground',
  neutral: 'bg-muted-foreground text-background',
} as const;

export type IconTileTone = keyof typeof TONES;

/** A small solid square that marks a top-level category (a direction, a kind of alert). Decorative: the text names it. */
export function IconTile({
  icon: Icon,
  tone = 'primary',
  className,
}: {
  icon: LucideIcon;
  tone?: IconTileTone;
  className?: string;
}) {
  return (
    <span
      className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-sm', TONES[tone], className)}
      aria-hidden="true"
    >
      <Icon className="size-4" />
    </span>
  );
}
