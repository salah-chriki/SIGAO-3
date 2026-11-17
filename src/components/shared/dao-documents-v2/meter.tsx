import { cn } from '@/lib/utils';

/**
 * How far along, at a glance. Decorative (the sentence beside it says the same in words), so no progressbar role:
 * that role means "an upload is running" in the documents section.
 */
export function Meter({ value, max, className }: { value: number; max: number; className?: string }) {
  const ratio = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className={cn('h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted', className)} aria-hidden>
      <div
        className={cn('h-full rounded-full transition-[width]', ratio === 1 ? 'bg-success' : 'bg-primary')}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}
