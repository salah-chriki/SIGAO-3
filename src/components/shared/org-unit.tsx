import { EMPTY_CELL } from '@/components/ui/table';
import { cn } from '@/lib/utils';

/**
 * « Direction › Division » as the DAO tables show it: the direction in the text colour, the division a step lighter,
 * so a column of them reads by direction first. Each table used to write it its own way (« DAF > DRH », a muted
 * « > DRH », « DAF/DRH »).
 */
export function OrgUnit({
  direction,
  division,
  className,
}: {
  direction?: string | null;
  division?: string | null;
  className?: string;
}) {
  if (!direction && !division) return <>{EMPTY_CELL}</>;
  return (
    <span className={cn('whitespace-nowrap', className)}>
      {direction}
      {direction && division && (
        <span className="text-muted-foreground">
          <span aria-hidden="true"> › </span>
          <span className="sr-only">, </span>
        </span>
      )}
      {division && <span className="text-muted-foreground">{division}</span>}
    </span>
  );
}
