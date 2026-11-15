'use client';

import { RotateCcw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, EMPTY_CELL } from '@/components/ui/table';
import { StageBadge, StatusBadge } from '@/components/ui/status-badge';
import { getRoleLabel } from '@/lib/role-labels';
import {
  calendarDaysText,
  formatDay,
  LEVEL_LABELS,
  stayLevel,
  workingDaysText,
  type Journey,
  type JourneyStep,
  type WorkCalendar,
} from '@/lib/follow-up';
import type { ProjectStage, UserRole } from '@/lib/types';

/**
 * « Parcours du dossier »: every stage move the server recorded, oldest first — when the dossier arrived, when it left,
 * how long it stayed (working days, calendar days beside), who moved it, and the reason given on a return. A stage
 * entered again after a return says which passage it is. Moves rebuilt from the history of a dossier older than these
 * records say « reconstitué »; a date nobody recorded says it was inferred.
 */
function Duration({ step }: { step: JourneyStep }) {
  if (step.toStage === 'CLOSED') return <>{EMPTY_CELL}</>;
  return (
    <span className="whitespace-nowrap tabular-nums" title={calendarDaysText(step.calendarDays)}>
      {step.workingDays === 0 ? '< 1 j. ouvré' : workingDaysText(step.workingDays)}
      {step.current && <span className="text-muted-foreground"> (en cours)</span>}
    </span>
  );
}

const KIND_LABELS: Record<JourneyStep['kind'], string | null> = {
  creation: 'Création',
  forward: null,
  return: 'Retour pour corrections',
  admin: 'Correction par l’administrateur',
};

/** The stay against its stage's thresholds, said in words (the colour of the swimlane bar). */
function Against({ step, thresholds }: { step: JourneyStep; thresholds?: WorkCalendar['thresholds'] }) {
  if (step.toStage === 'CLOSED' || !thresholds) return <>{EMPTY_CELL}</>;
  const level = stayLevel(step.toStage, step.workingDays, thresholds);
  if (level === 'legal') return <span className="text-sm text-muted-foreground">Délai légal</span>;
  const t = thresholds.find(x => x.stage === step.toStage);
  return (
    <span className="text-sm">
      {level === 'normal' ? (
        <span className="whitespace-nowrap text-muted-foreground">{LEVEL_LABELS.normal}</span>
      ) : (
        <StatusBadge tone={level === 'critical' ? 'danger' : 'warning'} icon={null} className="text-xs">
          {LEVEL_LABELS[level]}
        </StatusBadge>
      )}
      {t && (
        <span className="block text-xs text-muted-foreground">
          seuils {t.warningDays} / {t.criticalDays} j.
        </span>
      )}
    </span>
  );
}

function StageCell({ step }: { step: JourneyStep }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <StageBadge stage={step.toStage as ProjectStage} />
        {step.visit > 1 && (
          <StatusBadge tone="warning" icon={null} className="text-xs">
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            {step.visit}e passage
          </StatusBadge>
        )}
      </span>
      {KIND_LABELS[step.kind] && (
        <span className="mt-1 block text-xs text-muted-foreground">{KIND_LABELS[step.kind]}</span>
      )}
    </>
  );
}

const actor = (step: JourneyStep) =>
  step.actorName ? `${step.actorName}${step.actorRole ? ` (${getRoleLabel(step.actorRole as UserRole)})` : ''}` : null;

/**
 * The journey as a table from md, as one card per stay on phones (six columns do not fit 375 px). `bare`: without
 * its card frame and title, when the page around it already has them (/dao/[id]/parcours).
 */
export function JourneyTable({
  journey,
  thresholds,
  bare = false,
}: {
  journey: Journey;
  thresholds?: WorkCalendar['thresholds'];
  bare?: boolean;
}) {
  const steps = journey.steps;
  if (steps.length === 0) return null;
  const rebuilt = steps.some(s => s.reconstructed);
  const body = (
    <>
      <ol className="divide-y rounded-md border md:hidden" aria-label="Étapes du parcours">
        {steps.map(step => (
          <li key={step.id} className="space-y-2 p-3 text-sm" aria-current={step.current ? 'step' : undefined}>
            <StageCell step={step} />
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">Arrivée</dt>
              <dd className="tabular-nums">
                {formatDay(step.at)}
                {(step.reconstructed || step.inferred) && (
                  <span className="text-muted-foreground"> ({step.inferred ? 'date déduite' : 'reconstitué'})</span>
                )}
              </dd>
              <dt className="text-muted-foreground">Départ</dt>
              <dd className="tabular-nums">
                {step.leftAt ? formatDay(step.leftAt) : step.current ? 'en cours' : EMPTY_CELL}
              </dd>
              <dt className="text-muted-foreground">Durée</dt>
              <dd>
                <Duration step={step} />
              </dd>
              {thresholds && step.toStage !== 'CLOSED' && (
                <>
                  <dt className="text-muted-foreground">Délai</dt>
                  <dd>
                    <Against step={step} thresholds={thresholds} />
                  </dd>
                </>
              )}
              {actor(step) && (
                <>
                  <dt className="text-muted-foreground">Par</dt>
                  <dd className="break-words">{actor(step)}</dd>
                </>
              )}
              {step.remark && (
                <>
                  <dt className="text-muted-foreground">Motif</dt>
                  <dd className="whitespace-pre-line break-words">{step.remark}</dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ol>
      <div className="hidden md:block">
        <Table>
          <caption className="sr-only">Parcours du dossier, une ligne par séjour à une étape</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Étape</TableHead>
              <TableHead>Arrivée</TableHead>
              <TableHead>Départ</TableHead>
              <TableHead>Durée</TableHead>
              {thresholds && <TableHead>Délai</TableHead>}
              <TableHead>Par</TableHead>
              <TableHead>Motif</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {steps.map(step => (
              <TableRow key={step.id} aria-current={step.current ? 'step' : undefined}>
                <TableCell>
                  <StageCell step={step} />
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatDay(step.at)}
                  {(step.reconstructed || step.inferred) && (
                    <span className="block text-xs text-muted-foreground">
                      {step.inferred ? 'date déduite' : 'reconstitué'}
                    </span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {step.leftAt ? formatDay(step.leftAt) : EMPTY_CELL}
                </TableCell>
                <TableCell>
                  <Duration step={step} />
                </TableCell>
                {thresholds && (
                  <TableCell>
                    <Against step={step} thresholds={thresholds} />
                  </TableCell>
                )}
                <TableCell className="text-sm">
                  {step.actorName ?? EMPTY_CELL}
                  {step.actorRole && (
                    <span className="text-muted-foreground"> ({getRoleLabel(step.actorRole as UserRole)})</span>
                  )}
                </TableCell>
                <TableCell className="max-w-xs whitespace-pre-line break-words text-sm">
                  {step.remark ?? EMPTY_CELL}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
  if (bare) return body;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Parcours du dossier</CardTitle>
        <CardDescription>
          Chaque changement d’étape enregistré, avec le temps passé à l’étape en jours ouvrés (samedis, dimanches et
          jours fériés exclus).
          {journey.returns > 0 &&
            ` ${journey.returns} retour${journey.returns > 1 ? 's' : ''} pour corrections sur la vie du dossier.`}
          {rebuilt &&
            ' Les étapes marquées « reconstitué » ont été déduites de l’historique enregistré avant le suivi des changements d’étape.'}
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
