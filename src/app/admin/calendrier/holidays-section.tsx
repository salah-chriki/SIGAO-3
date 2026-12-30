'use client';

import { useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarCheck, CalendarOff, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { DecisionDialog } from '@/components/ui/decision-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge } from '@/components/ui/status-badge';
import { LinkRow, Reference } from '@/components/shared/dao-table-cells';
import { TransitionLink } from '@/components/shared/transition-link';
import { RowChevronCell, RowChevronHead } from '@/components/shared/row-link';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import { Skeleton } from '@/components/ui/skeleton';
import { useUrlParam } from '@/hooks/use-url-param';
import { useToast } from '@/hooks/use-toast';
import { mutateApi } from '@/lib/api';
import { getHolidayProposal } from '@/lib/data';
import { unwrap } from '@/lib/api-error';
import { categorizeError } from '@/lib/error-handling';
import {
  formatDay,
  LEVEL_LABELS,
  workingDaysText,
  type Holiday,
  type HolidayChange,
  type HolidayProposal,
  type WorkCalendar,
} from '@/lib/follow-up';

/**
 * « Jours fériés » (admin calendar). No blind scraping: the year is filled from the legal list (fixed days,
 * confirmed) and the religious feasts are estimated from the Umm al-Qura calendar (+1 day, backtested on 2021–2026:
 * right 16 times out of 24, otherwise one day late), marked « provisoire » until the functional administrator
 * confirms the date the Ministère des Habous announced, with that source. Moving one day of a feast moves its other
 * day. An outside list (Nager.Date) can be shown beside the proposal when the server is set up for it: never imported.
 * Every change says which dossiers in progress it moved (SIGAO-API HolidayImpactService).
 */

type Impact = HolidayChange<unknown>['impact'];

const parseDay = (value: string) => {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const weekday = (value: string) => format(parseDay(value), 'EEE d MMM', { locale: fr });
const KIND_LABELS = { fixed: 'Date fixe', religious: 'Fête religieuse', other: 'Ajouté à la main' } as const;

/** Holidays listed before « Afficher plus » (the year's summary above counts them all) */
const HOLIDAYS_SHOWN = 10;

function StatusCell({ holiday }: { holiday: Holiday }) {
  if (holiday.status === 'provisional')
    return (
      <StatusBadge tone="pending" className="text-xs">
        Provisoire
      </StatusBadge>
    );
  return (
    <StatusBadge tone="success" className="text-xs">
      Confirmé
    </StatusBadge>
  );
}

/** What a holiday change did to the dossiers in progress. */
function ImpactPanel({ impact, onClose }: { impact: Impact; onClose: () => void }) {
  const moved = impact.moved;
  const { visible, remaining, more } = useShowMore(moved, 5);
  return (
    <Alert role="status">
      <CalendarCheck className="h-4 w-4" aria-hidden="true" />
      <AlertTitle>
        {moved.length === 0
          ? `Aucun dossier en cours n’est touché (${impact.checked} vérifiés)`
          : `${moved.length} attente${moved.length > 1 ? 's' : ''} recalculée${moved.length > 1 ? 's' : ''} sur ${impact.checked} dossiers en cours`}
      </AlertTitle>
      <AlertDescription className="space-y-3">
        {moved.length > 0 && (
          <Table containerClassName="rounded-md border" scrollLabel="Attentes recalculées">
            <TableHeader>
              <TableRow>
                <TableHead>Dossier</TableHead>
                <TableHead>Chez</TableHead>
                <TableHead>Attente</TableHead>
                <TableHead>Délai</TableHead>
                <TableHead>Attente longue / bloqué à partir du</TableHead>
                <RowChevronHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map(m => (
                <LinkRow key={`${m.projectId}:${m.holder}`} href={`/dao/${m.projectId}`}>
                  <TableCell>
                    <TransitionLink href={`/dao/${m.projectId}`} className="font-medium hover:underline">
                      {m.reference ? <Reference value={m.reference} /> : m.title}
                    </TransitionLink>
                  </TableCell>
                  <TableCell className="text-sm">{m.holder}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {workingDaysText(m.workingDaysBefore)} → {workingDaysText(m.workingDaysAfter)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {m.levelBefore === m.levelAfter
                      ? LEVEL_LABELS[m.levelAfter]
                      : `${LEVEL_LABELS[m.levelBefore]} → ${LEVEL_LABELS[m.levelAfter]}`}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-sm">
                    {formatDay(m.warningBefore)} → {formatDay(m.warningAfter)} · {formatDay(m.criticalBefore)} →{' '}
                    {formatDay(m.criticalAfter)}
                  </TableCell>
                  <RowChevronCell />
                </LinkRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ShowMoreButton remaining={remaining} onClick={more} feminine label="attentes recalculées" />
        <Button variant="outline" size="sm" onClick={onClose}>
          Fermer
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function AddHolidayForm({ onAdded }: { onAdded: (change: HolidayChange<Holiday>) => Promise<void> }) {
  const [date, setDate] = useState('');
  const [label, setLabel] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const errors = {
    date: !date ? 'La date est obligatoire.' : undefined,
    label: !label.trim()
      ? 'Le libellé est obligatoire.'
      : label.trim().length > 120
        ? '120 caractères au plus.'
        : undefined,
  };
  const shown = (e?: string) => (submitted ? e : undefined);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (errors.date || errors.label) return;
    setSaving(true);
    setServerError(null);
    try {
      const change = unwrap(
        await mutateApi<HolidayChange<Holiday>>('work-calendar/holidays', {
          method: 'POST',
          body: JSON.stringify({ date, label: label.trim() }),
        })
      );
      await onAdded(change);
      setDate('');
      setLabel('');
      setSubmitted(false);
    } catch (e) {
      setServerError(categorizeError(e).userMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={add} noValidate className="space-y-3" aria-labelledby="add-holiday-title">
      <h3 id="add-holiday-title" className="text-sm font-semibold">
        Ajouter un jour exceptionnel
      </h3>
      <p className="text-sm text-muted-foreground">
        Un jour hors de la liste légale, par exemple une suspension du travail décidée par le Chef du gouvernement.
      </p>
      {serverError && (
        <Alert variant="destructive">
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <FormField label="Date" required error={shown(errors.date)}>
          <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
        </FormField>
        <FormField label="Libellé" required error={shown(errors.label)}>
          <Input
            value={label}
            onChange={e => setLabel(e.target.value)}
            placeholder="Ex. Suspension du travail (Aïd al-Fitr)"
            autoComplete="off"
          />
        </FormField>
        <Button type="submit" variant="outline" disabled={saving} aria-busy={saving}>
          <Plus /> Ajouter
        </Button>
      </div>
    </form>
  );
}

export function HolidaysSection({ calendar, reload }: { calendar: WorkCalendar; reload: () => Promise<void> }) {
  const { toast } = useToast();
  const thisYear = new Date().getFullYear();
  const years = useMemo(() => {
    const set = new Set<number>([thisYear - 1, thisYear, thisYear + 1]);
    for (const h of calendar.holidays) set.add(Number(h.date.slice(0, 4)));
    return [...set].sort((a, b) => b - a);
  }, [calendar.holidays, thisYear]);
  const [yearParam, setYearParam] = useUrlParam('annee', String(thisYear));
  const year = years.find(y => String(y) === yearParam) ?? thisYear;
  // the estimate for one year and one list of holidays: a new year or list has none until it arrives
  const [estimate, setEstimate] = useState<{
    year: number;
    holidays: WorkCalendar['holidays'];
    proposal: HolidayProposal | null;
    failed: boolean;
  } | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [confirming, setConfirming] = useState<Holiday | null>(null);
  const [deleting, setDeleting] = useState<Holiday | null>(null);
  const [impact, setImpact] = useState<Impact | null>(null);

  const holidays = calendar.holidays.filter(h => h.date.startsWith(String(year)));
  const provisional = holidays.filter(h => h.status === 'provisional');
  const list = useShowMore(holidays, HOLIDAYS_SHOWN, String(year));

  useEffect(() => {
    const holidays = calendar.holidays;
    let live = true;
    getHolidayProposal(year).then(
      proposal => live && setEstimate({ year, holidays, proposal, failed: false }),
      () => live && setEstimate({ year, holidays, proposal: null, failed: true })
    );
    return () => {
      live = false;
    };
  }, [year, calendar.holidays]);
  const current = estimate && estimate.year === year && estimate.holidays === calendar.holidays ? estimate : null;
  const proposal = current?.proposal ?? null;
  const proposalFailed = current?.failed ?? false;

  const missing = proposal?.days.filter(d => d.state === 'missing') ?? [];
  // a confirmed date that differs from the estimate is the normal case (the estimate is a day late a third of the time):
  // only an estimate that disagrees with a still-provisional day, or a day already taken by another holiday, is shown
  const different =
    proposal?.days.filter(
      d => d.state === 'taken' || (d.state === 'different' && d.existing?.status !== 'confirmed')
    ) ?? [];
  const externalOnly = proposal?.external.filter(e => !e.inCalendar) ?? [];

  const done = async (change: { impact: Impact }, title: string) => {
    await reload();
    setImpact(change.impact);
    toast({ title, description: `Attentes de dossiers recalculées : ${change.impact.moved.length}.` });
  };

  const apply = async (): Promise<boolean> => {
    try {
      const change = unwrap(
        await mutateApi<HolidayChange<Holiday[]>>(`work-calendar/holidays/proposal/${year}`, { method: 'POST' })
      );
      await done(change, `Jours ajoutés pour ${year} : ${change.result.length}`);
      return true;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Ajout impossible', description: categorizeError(e).userMessage });
      return false;
    }
  };

  const confirm = async (date: Date | undefined, source: string): Promise<boolean> => {
    if (!confirming || !date) return false;
    try {
      const change = unwrap(
        await mutateApi<HolidayChange<Holiday[]>>(`work-calendar/holidays/${confirming.id}`, {
          method: 'PUT',
          body: JSON.stringify({ date: format(date, 'yyyy-MM-dd'), source: source.trim() }),
        })
      );
      await done(change, `${confirming.label.replace(/ \((1er|2e) jour\)$/, '')} : date confirmée`);
      return true;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Confirmation impossible', description: categorizeError(e).userMessage });
      return false;
    }
  };

  const remove = async (): Promise<boolean> => {
    if (!deleting) return false;
    try {
      const change = unwrap(
        await mutateApi<HolidayChange<boolean>>(`work-calendar/holidays/${deleting.id}`, { method: 'DELETE' })
      );
      await done(change, 'Jour férié supprimé');
      return true;
    } catch (e) {
      toast({ variant: 'destructive', title: 'Suppression impossible', description: categorizeError(e).userMessage });
      return false;
    }
  };

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
        <div className="space-y-2">
          <CardTitle>Jours fériés</CardTitle>
          <CardDescription>
            Les jours à date fixe viennent de la liste légale. Les fêtes religieuses sont estimées (calendrier Umm
            al-Qura, décalé d’un jour) et restent « provisoires » jusqu’à l’annonce du ministère des Habous, en général
            la veille : confirmez alors la date annoncée et sa source. Un jour provisoire compte déjà comme férié ;
            l’estimation est juste ou en avance d’un jour sur la date réelle, jamais en retard.
          </CardDescription>
        </div>
        <div className="grid w-32 shrink-0 gap-1">
          <span id="holiday-year-label" className="text-sm font-medium">
            Année
          </span>
          <Select value={String(year)} onValueChange={setYearParam}>
            <SelectTrigger aria-labelledby="holiday-year-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map(y => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {impact && <ImpactPanel impact={impact} onClose={() => setImpact(null)} />}

        {/* the year at a glance: what is there, what is still an estimate, what the legal list would add */}
        <div className="flex flex-col gap-3 rounded-md border bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            <span className="font-semibold">{year} :</span> {holidays.length} jour{holidays.length > 1 ? 's' : ''} férié
            {holidays.length > 1 ? 's' : ''}
            {provisional.length > 0 && (
              <>
                , dont{' '}
                <span className="font-semibold">
                  {provisional.length} provisoire{provisional.length > 1 ? 's' : ''}
                </span>{' '}
                à confirmer
              </>
            )}
            {proposal && missing.length > 0 && `. La liste légale en propose ${missing.length} de plus.`}
            {proposal && missing.length === 0 && '. Tous les jours de la liste légale y sont.'}
            {proposalFailed && '. La proposition n’a pas pu être chargée.'}
          </p>
          {/* the proposal comes after the calendar: its place is held, and the first load waits for it (LoadingGate) */}
          {!current && <Skeleton className="h-10 w-full shrink-0 sm:w-44" />}
          {missing.length > 0 && (
            <Button onClick={() => setApplyOpen(true)}>
              <Wand2 /> Compléter {year}
            </Button>
          )}
        </div>

        {different.length > 0 && (
          <Alert>
            <AlertDescription>
              {different.length} jour{different.length > 1 ? 's' : ''} du calendrier diffère
              {different.length > 1 ? 'nt' : ''} de l’estimation ou tombe{different.length > 1 ? 'nt' : ''} sur un autre
              jour férié :{' '}
              {different
                .map(d => `${d.label} (estimé le ${formatDay(d.date)}, enregistré le ${formatDay(d.existing?.date)})`)
                .join(' ; ')}
              . La date enregistrée est gardée.
            </AlertDescription>
          </Alert>
        )}

        {holidays.length === 0 ? (
          <EmptyState
            icon={CalendarOff}
            title={`Aucun jour férié pour ${year}`}
            description="Seuls les samedis et dimanches sont exclus du décompte. « Compléter » ajoute les jours de la liste légale et l’estimation des fêtes religieuses."
          />
        ) : (
          <>
            <ul className="divide-y rounded-md border md:hidden">
              {list.visible.map(h => (
                <li key={h.id} className="space-y-2 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{h.label}</p>
                      <p className="tabular-nums text-muted-foreground">{weekday(h.date)}</p>
                    </div>
                    <StatusCell holiday={h} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {KIND_LABELS[h.kind]} · {h.source ?? 'Source non indiquée'}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setConfirming(h)}>
                      {h.status === 'provisional' ? <CalendarCheck /> : <Pencil />}
                      {h.status === 'provisional' ? 'Confirmer la date' : 'Changer la date'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Supprimer ${h.label} du ${formatDay(h.date)}`}
                      onClick={() => setDeleting(h)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden md:block">
              <Table containerClassName="rounded-md border" scrollLabel={`Jours fériés ${year}`}>
                <caption className="sr-only">Jours fériés {year}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Jour férié</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.visible.map(h => (
                    <TableRow key={h.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{weekday(h.date)}</TableCell>
                      <TableCell>
                        <span className="font-medium">{h.label}</span>
                        <span className="block text-xs text-muted-foreground">{KIND_LABELS[h.kind]}</span>
                      </TableCell>
                      <TableCell>
                        <StatusCell holiday={h} />
                        {h.status === 'confirmed' &&
                          h.estimatedDate &&
                          h.estimatedDate.slice(0, 10) !== h.date.slice(0, 10) && (
                            <span className="block text-xs text-muted-foreground">
                              estimé le {formatDay(h.estimatedDate)}
                            </span>
                          )}
                      </TableCell>
                      <TableCell className="max-w-xs break-words text-sm text-muted-foreground">
                        {h.source ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <Button
                          size="sm"
                          variant={h.status === 'provisional' ? 'outline' : 'ghost'}
                          onClick={() => setConfirming(h)}
                        >
                          {h.status === 'provisional' ? <CalendarCheck /> : <Pencil />}
                          {h.status === 'provisional' ? 'Confirmer' : 'Changer'}
                          <span className="sr-only">
                            {' '}
                            la date de {h.label} du {formatDay(h.date)}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Supprimer ${h.label} du ${formatDay(h.date)}`}
                          onClick={() => setDeleting(h)}
                          className="ml-1"
                        >
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ShowMoreButton remaining={list.remaining} onClick={list.more} label={`jours fériés ${year}`} />
          </>
        )}

        {proposal?.externalEnabled && (
          <section aria-labelledby="external-holidays-title" className="space-y-2">
            <h3 id="external-holidays-title" className="text-sm font-semibold">
              Avis extérieur ({proposal.externalSource})
            </h3>
            {proposal.externalError ? (
              <p className="text-sm text-muted-foreground">{proposal.externalError}</p>
            ) : externalOnly.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chaque jour de cette liste est dans le calendrier.</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Jours listés ailleurs mais absents du calendrier, à vérifier (rien n’est importé) :{' '}
                {externalOnly.map(e => `${formatDay(e.date)} ${e.name}`).join(' ; ')}.
              </p>
            )}
          </section>
        )}

        <AddHolidayForm onAdded={change => done(change, 'Jour férié ajouté')} />
      </CardContent>

      <DecisionDialog
        open={applyOpen}
        onOpenChange={setApplyOpen}
        title={`Compléter les jours fériés ${year} ?`}
        description="Ces jours seront ajoutés. Les dates fixes sont confirmées ; les fêtes religieuses sont des estimations, à confirmer à l’annonce du ministère des Habous."
        confirmLabel={`Ajouter ${missing.length} jour${missing.length > 1 ? 's' : ''}`}
        onConfirm={apply}
      >
        <ul className="max-h-72 divide-y overflow-y-auto rounded-md border text-sm">
          {missing.map(d => (
            <li key={`${d.groupKey}:${d.dayIndex}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>
                <span className="tabular-nums text-muted-foreground">{weekday(d.date)}</span> {d.label}
              </span>
              {d.estimated && (
                <StatusBadge tone="pending" icon={null} className="text-xs">
                  estimation
                </StatusBadge>
              )}
            </li>
          ))}
        </ul>
      </DecisionDialog>

      <DecisionDialog
        open={!!confirming}
        onOpenChange={open => !open && setConfirming(null)}
        title={confirming?.status === 'provisional' ? 'Confirmer la date annoncée' : 'Changer la date'}
        description={
          confirming
            ? `${confirming.label}, aujourd’hui le ${formatDay(confirming.date)}${
                confirming.groupKey ? ' : l’autre jour de la fête se déplace d’autant' : ''
              }. Les attentes des dossiers sont recalculées aussitôt.`
            : undefined
        }
        confirmLabel="Enregistrer la date"
        date={
          confirming
            ? {
                label: 'Date annoncée',
                defaultValue: parseDay(confirming.date),
                min: addDays(parseDay(confirming.date), -60),
                max: addDays(parseDay(confirming.date), 60),
              }
            : undefined
        }
        comment={{
          label: 'Source',
          hint: 'Où la date a été annoncée, pour qu’un autre puisse la vérifier.',
          placeholder: 'Ex. Communiqué du ministère des Habous du 19/03/2026',
          required: true,
          minLength: 3,
        }}
        onConfirm={result => confirm(result.date, result.comment)}
      />

      <DecisionDialog
        open={!!deleting}
        onOpenChange={open => !open && setDeleting(null)}
        title="Supprimer le jour férié"
        description={
          deleting
            ? `Le ${formatDay(deleting.date)} (${deleting.label}) sera de nouveau compté comme jour ouvré dans toutes les attentes.`
            : undefined
        }
        confirmLabel="Supprimer"
        tone="destructive"
        onConfirm={remove}
      />
    </Card>
  );
}
