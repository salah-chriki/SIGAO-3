import { unitsPerDot, type MonthCount } from '@/lib/monthly-counts';
import { cn } from '@/lib/utils';

const ROWS = 6;
const CELL = 8;
const MARK = 5;

/**
 * Small columns of square marks, neutral except the last month. A picture only: screen readers get the figures as a list.
 * A month at zero keeps one faint mark, so the time axis has no hole.
 */
export function DottedChart({ data, unit }: { data: MonthCount[]; /** « dossier » */ unit: string }) {
  const perDot = unitsPerDot(Math.max(...data.map(d => d.value)), ROWS);
  const plural = (n: number) => `${n} ${unit}${n > 1 ? 's' : ''}`;
  return (
    <div className="space-y-1">
      <ul className="sr-only">
        {data.map(d => (
          <li key={d.label}>
            {d.label} : {plural(d.value)}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${data.length * CELL} ${ROWS * CELL}`}
        preserveAspectRatio="xMinYMax meet"
        className="h-12 w-full"
        aria-hidden="true"
      >
        {data.map((d, column) => (
          <g key={d.label}>
            <title>{`${d.label} : ${plural(d.value)}`}</title>
            {Array.from({ length: Math.max(1, Math.ceil(d.value / perDot)) }, (_, row) => (
              <rect
                key={row}
                x={column * CELL + (CELL - MARK) / 2}
                y={(ROWS - row) * CELL - (CELL + MARK) / 2}
                width={MARK}
                height={MARK}
                className={cn(
                  d.value === 0 ? 'fill-border' : column === data.length - 1 ? 'fill-primary' : 'fill-input'
                )}
              />
            ))}
          </g>
        ))}
      </svg>
      <p className="text-xs text-muted-foreground" aria-hidden="true">
        {data.length} derniers mois{perDot > 1 && ` · 1 carré = ${perDot} ${unit}s`}
      </p>
    </div>
  );
}
