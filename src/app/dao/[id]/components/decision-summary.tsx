'use client';

import type { Project } from '@/lib/types';
import { formatMAD } from '@/lib/format-amount';
import { formatDateTime } from '@/lib/formatDateTime';

/**
 * "Ce que vous validez": the facts a validator decides on, beside the decision, so the CE, the SB and the SM don't
 * have to switch to the "Dossier" tab and back for each dossier. Read-only; the full dossier stays in "Dossier".
 */
export function DecisionSummary({ project, title = 'Ce que vous validez' }: { project: Project; title?: string }) {
  const { dao } = project;
  const lots = dao.lots ?? [];
  const total = dao.estimatedBudget ?? lots.reduce((sum, lot) => sum + (Number(lot.estimatedBudget) || 0), 0);
  const facts: [string, string | undefined][] = [
    ['Référence', dao.reference],
    ['Nature', dao.nature],
    ['Mode de passation', dao.passationMode],
    [
      'Lancement prévu',
      dao.expectedLaunchDate ? formatDateTime(dao.expectedLaunchDate, 'dd/MM/yyyy', false) : undefined,
    ],
  ];

  return (
    <section aria-labelledby="decision-summary-heading" className="rounded-md border bg-muted-subtle p-4 text-sm">
      <h3 id="decision-summary-heading" className="font-semibold">
        {title}
      </h3>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="text-muted-foreground">Estimation totale</span>
        <span className="text-base font-semibold tabular-nums">{formatMAD(total)}</span>
        {lots.length > 1 && <span className="text-muted-foreground">({lots.length} lots)</span>}
      </p>
      {lots.length > 1 && (
        <ul className="mt-2 space-y-1" aria-label="Estimation par lot">
          {lots.map(lot => (
            <li key={lot.id ?? lot.lotNumber} className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 break-words">
                Lot {lot.lotNumber}
                {lot.title ? ` : ${lot.title}` : ''}
              </span>
              <span className="shrink-0 tabular-nums">{formatMAD(lot.estimatedBudget)}</span>
            </li>
          ))}
        </ul>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        {facts
          .filter(([, value]) => !!value)
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
