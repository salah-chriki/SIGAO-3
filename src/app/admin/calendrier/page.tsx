'use client';

import { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { withAuth } from '@/hooks/withAuth';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadError } from '@/components/shared/load-error';
import { useToast } from '@/hooks/use-toast';
import { mutateApi } from '@/lib/api';
import { unwrap } from '@/lib/api-error';
import { categorizeError } from '@/lib/error-handling';
import { getWorkCalendar } from '@/lib/data';
import { type WorkCalendar } from '@/lib/follow-up';
import { STAGE_DISPLAY_NAMES } from '@/lib/organization';
import { HolidaysSection } from './holidays-section';
import { PAGE_STACK } from '@/lib/page-frames';
import { LoadingGate } from '@/components/ui/loading-gate';
import { WorkCalendarPageSkeleton } from '@/components/ui/loading-skeletons';

/**
 * The working-day calendar and the wait thresholds (business-alignment plan, phase 3). Service waits are counted in
 * working days: Saturdays, Sundays and the holidays below are not counted. Each stage's thresholds decide when a
 * dossier waiting at it is shown as « Attente longue » or « Bloqué » in the lists, on the dossier page and in the
 * alerts. A stage nobody has set uses the defaults, and the screens say so. Every change is written to the audit
 * journal (SIGAO-API WorkCalendarService).
 */

type ThresholdRow = WorkCalendar['thresholds'][number];

function ThresholdEditor({ row, onSaved }: { row: ThresholdRow; onSaved: () => Promise<void> }) {
  const { toast } = useToast();
  const [warning, setWarning] = useState(String(row.warningDays));
  const [critical, setCritical] = useState(String(row.criticalDays));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // the saved values come back into the fields when they change
  const [shown, setShown] = useState({ warningDays: row.warningDays, criticalDays: row.criticalDays });
  if (shown.warningDays !== row.warningDays || shown.criticalDays !== row.criticalDays) {
    setShown({ warningDays: row.warningDays, criticalDays: row.criticalDays });
    setWarning(String(row.warningDays));
    setCritical(String(row.criticalDays));
  }

  const w = Number(warning);
  const c = Number(critical);
  const invalid =
    !Number.isInteger(w) || !Number.isInteger(c) || w < 1 || c > 365 || c <= w
      ? 'Il faut 1 ≤ attente longue < bloqué ≤ 365.'
      : null;
  const changed = w !== row.warningDays || c !== row.criticalDays;
  const stage = STAGE_DISPLAY_NAMES[row.stage as keyof typeof STAGE_DISPLAY_NAMES] ?? row.stage;

  const save = async () => {
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      unwrap(
        await mutateApi(`work-calendar/thresholds/${row.stage}`, {
          method: 'PUT',
          body: JSON.stringify({ warningDays: w, criticalDays: c }),
        })
      );
      await onSaved();
      toast({ title: 'Seuils enregistrés', description: stage });
    } catch (e) {
      setError(categorizeError(e).userMessage);
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    setError(null);
    try {
      unwrap(await mutateApi(`work-calendar/thresholds/${row.stage}`, { method: 'DELETE' }));
      await onSaved();
      toast({ title: 'Seuils par défaut rétablis', description: stage });
    } catch (e) {
      setError(categorizeError(e).userMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <TableRow>
      <TableCell className="font-medium">
        {stage}
        {row.isDefault && (
          <StatusBadge tone="neutral" icon={null} className="ml-2 text-xs">
            par défaut
          </StatusBadge>
        )}
        {error && (
          <p role="alert" className="mt-1 text-xs font-normal text-destructive">
            {error}
          </p>
        )}
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={1}
          max={364}
          inputMode="numeric"
          className="w-24"
          value={warning}
          onChange={e => setWarning(e.target.value)}
          aria-label={`Attente longue à partir de (jours ouvrés), ${stage}`}
        />
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={2}
          max={365}
          inputMode="numeric"
          className="w-24"
          value={critical}
          onChange={e => setCritical(e.target.value)}
          aria-label={`Bloqué à partir de (jours ouvrés), ${stage}`}
        />
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" onClick={save} disabled={saving || !changed} aria-busy={saving}>
            Enregistrer
          </Button>
          {/* the slot stays when there is nothing to reset, so every « Enregistrer » is in one column */}
          {row.isDefault ? (
            <span className="size-10 shrink-0" aria-hidden="true" />
          ) : (
            <Button
              size="icon"
              variant="ghost"
              onClick={reset}
              disabled={saving}
              aria-label={`Rétablir les seuils par défaut, ${stage}`}
            >
              <RotateCcw />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function WorkCalendarPage() {
  const [calendar, setCalendar] = useState<WorkCalendar | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      getWorkCalendar().then(
        calendar => {
          setCalendar(calendar);
          setFailed(false);
        },
        () => setFailed(true)
      ),
    []
  );

  useEffect(() => {
    void load();
  }, [load]);

  const header = (
    <PageHeader
      title="Calendrier et seuils"
      description="Les attentes des services se comptent en jours ouvrés : samedis, dimanches et jours fériés ci-dessous exclus. Les délais légaux restent en jours calendaires."
    />
  );

  if (failed)
    return (
      <div className={PAGE_STACK}>
        {header}
        <LoadError title="Le calendrier n’a pas pu être chargé" onRetry={() => void load()} />
      </div>
    );
  if (!calendar) return <WorkCalendarPageSkeleton />;

  return (
    <div className={PAGE_STACK}>
      {header}

      <Card>
        <CardHeader>
          <CardTitle>Seuils d’attente par étape</CardTitle>
          <CardDescription>
            À partir de ces durées, en jours ouvrés depuis l’arrivée du dossier chez celui qui le détient, le dossier
            est signalé « Attente longue » puis « Bloqué ». Sans réglage, les seuils par défaut s’appliquent (
            {calendar.defaultWarningDays} et {calendar.defaultCriticalDays} jours ouvrés) : ils ne reposent sur aucune
            règle de l’ONSSA et sont à fixer par étape. Le délai légal de remise des offres n’est jamais signalé.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table containerClassName="rounded-md border" scrollLabel="Seuils d’attente par étape">
            <TableHeader>
              <TableRow>
                <TableHead>Étape</TableHead>
                <TableHead>Attente longue (j. ouvrés)</TableHead>
                <TableHead>Bloqué (j. ouvrés)</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {calendar.thresholds.map(row => (
                <ThresholdEditor key={row.stage} row={row} onSaved={load} />
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <HolidaysSection calendar={calendar} reload={load} />
    </div>
  );
}

const AuthedWorkCalendarPage = withAuth(WorkCalendarPage, ['Admin', 'FunctionalAdmin']);

/** The calendar, then the legal list's proposal: one placeholder until both are there */
export default function WorkCalendarRoute() {
  return (
    <LoadingGate skeleton={<WorkCalendarPageSkeleton />}>
      <AuthedWorkCalendarPage />
    </LoadingGate>
  );
}
