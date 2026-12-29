'use client';

import { useId, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, Check, FolderOpen, MessageSquareWarning } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/lib/formatDateTime';

/**
 * The "Action" tab's one layout, whatever the role and the stage. It answers three questions in reading order:
 *
 * 1. What do I have to do? A badge (à vous / retourné pour corrections / suivi), the task as the title, one
 *    sentence on how.
 * 2. What do I decide on? The body: the facts, the remarks that came back, the steps of a sequence.
 * 3. What happens next? "Et ensuite ?" says where each decision sends the dossier and who acts then, before the
 *    click, not only in the confirmation dialog. The decision buttons close the card (sticky on long pages), the
 *    reason they wait (documents to read…) right above them.
 *
 * Documents are a quiet link in the header ("Documents du dossier"), not a coloured banner competing with the task.
 * With `aside` (the documents to read before deciding), the card and the aside sit side by side on wide screens;
 * on narrower ones the aside comes first.
 */

export type ActionPanelKind = 'action' | 'correction' | 'follow';

export interface ActionOutcome {
  /** The decision, as the user would say it: "Si vous validez" */
  when: string;
  /** Where the dossier goes and who acts then: "le dossier passe au Service Budget, qui valide l’estimation." */
  then: ReactNode;
}

const KIND_BADGE: Record<ActionPanelKind, { label: string; tone: 'info' | 'danger' | 'neutral' }> = {
  action: { label: 'À vous d’agir', tone: 'info' },
  correction: { label: 'Retourné pour corrections', tone: 'danger' },
  follow: { label: 'Suivi', tone: 'neutral' },
};

interface ActionPanelProps {
  /** The task, as a verb phrase: "Valider l’estimation" */
  title: string;
  /** How to do it, in one sentence */
  instruction?: ReactNode;
  kind?: ActionPanelKind;
  /** Opens the "Dossier" tab; shown as a link in the header */
  onOpenDocuments?: () => void;
  /** What the decision is about: facts, remarks, the steps of a sequence */
  children?: ReactNode;
  /** Where each decision sends the dossier */
  outcomes?: ActionOutcome[];
  /** The decision buttons */
  actions?: ReactNode;
  /** Why the buttons wait; given an id, the buttons point to it with aria-describedby */
  blockedReason?: string | null;
  blockedId?: string;
  /** Keep the buttons at the bottom of the screen while the body scrolls (long pages, validation) */
  stickyActions?: boolean;
  /** Shown beside the card on wide screens, under it on narrow ones (the documents to read) */
  aside?: ReactNode;
  className?: string;
}

export function ActionPanel({
  title,
  instruction,
  kind = 'action',
  onOpenDocuments,
  children,
  outcomes,
  actions,
  blockedReason,
  blockedId,
  stickyActions = false,
  aside,
  className,
}: ActionPanelProps) {
  const headingId = useId();
  const badge = KIND_BADGE[kind];
  const card = (
    <section
      aria-labelledby={headingId}
      className={cn(
        'min-w-0 rounded-lg border bg-card text-card-foreground',
        kind === 'action' && 'border-primary-border',
        kind === 'correction' && 'border-destructive-border',
        className
      )}
    >
      <header className="flex flex-col gap-3 p-4 sm:p-6 sm:pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge tone={badge.tone} icon={kind === 'correction' ? MessageSquareWarning : null}>
            {badge.label}
          </StatusBadge>
          {onOpenDocuments && (
            <Button variant="link" size="sm" className="h-auto px-0" onClick={onOpenDocuments}>
              <FolderOpen aria-hidden="true" />
              Documents du dossier
            </Button>
          )}
        </div>
        <div className="space-y-1">
          <h3 id={headingId} className="break-words text-xl font-semibold leading-tight">
            {title}
          </h3>
          {instruction && <p className="text-sm text-muted-foreground">{instruction}</p>}
        </div>
      </header>

      {(children || (outcomes && outcomes.length > 0)) && (
        <div className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
          {children}
          {outcomes && outcomes.length > 0 && <NextSteps outcomes={outcomes} />}
        </div>
      )}

      {actions && (
        <footer
          className={cn(
            'flex flex-col gap-3 rounded-b-lg border-t bg-card p-4 sm:px-6',
            stickyActions && 'sticky bottom-0 z-10'
          )}
        >
          {blockedReason && (
            <p id={blockedId} role="status" className="flex items-start gap-2 text-sm font-medium text-warning-text">
              <AlertCircle className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
              {blockedReason}
            </p>
          )}
          {/* Pass the forward decision last: it ends up on the right on wide screens, on top on phones */}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            {actions}
          </div>
        </footer>
      )}
    </section>
  );

  if (!aside) return card;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(28rem,40rem)]">
      {card}
      {/* Narrow screens stack them: what to read comes first, so the disabled decision below already has its reason */}
      <div className="order-first min-w-0 lg:order-none">{aside}</div>
    </div>
  );
}

/** "Et ensuite ?": where each decision sends the dossier */
export function NextSteps({ outcomes, title = 'Et ensuite ?' }: { outcomes: ActionOutcome[]; title?: string }) {
  return (
    <section aria-label={title} className="rounded-md border border-dashed p-3 text-sm sm:p-4">
      <h4 className="mb-2 font-semibold">{title}</h4>
      <ul className="space-y-2">
        {outcomes.map(outcome => (
          <li key={outcome.when} className="flex items-start gap-2">
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0">
              <span className="font-medium">{outcome.when}</span>, {outcome.then}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The remarks a dossier came back with, quoted as written: who sent them back and when. Plain text, not italics in a
 * red box: the user has to read them, not be alarmed by them.
 */
export function ReturnedRemarks({
  from,
  date,
  comment,
  children,
}: {
  /** "du Service Marché", "du Contrôleur d’État" */
  from: string;
  date?: Date | string;
  comment?: string;
  /** What to do with them, one sentence */
  children?: ReactNode;
}) {
  return (
    <section
      aria-label="Remarques à traiter"
      className="rounded-md border border-destructive-border border-l-4 border-l-destructive bg-destructive-subtle p-3 text-sm sm:p-4"
    >
      <p className="font-semibold text-destructive">
        Remarques {from}
        {date && <span className="font-normal"> · {formatDateTime(date, 'd MMM yyyy', false)}</span>}
      </p>
      {comment ? (
        <blockquote className="mt-2 whitespace-pre-line break-words rounded-sm bg-card p-3 text-foreground">
          {comment}
        </blockquote>
      ) : (
        <p className="mt-1 text-foreground">Aucun commentaire n’a été joint.</p>
      )}
      {children && <p className="mt-2 text-foreground">{children}</p>}
    </section>
  );
}

/**
 * The reply that came back with a DAO the user had returned: what its author says they changed, so the second reading
 * starts from the changes. Neutral, not red: it is information, not a problem.
 */
export function RemarkResponseNote({ from, date, text }: { from: string; date: Date | string; text: string }) {
  return (
    <section
      aria-label="Réponse aux remarques"
      className="rounded-md border border-l-4 border-l-primary p-3 text-sm sm:p-4"
    >
      <p className="font-semibold">
        Réponse {from} à vos remarques
        <span className="font-normal text-muted-foreground"> · {formatDateTime(date, 'd MMM yyyy')}</span>
      </p>
      <blockquote className="mt-2 whitespace-pre-line break-words rounded-sm bg-muted-subtle p-3 text-foreground">
        {text}
      </blockquote>
    </section>
  );
}

/**
 * One thing the decision depends on (an opinion given, a document required), as a row of the card body: what it is,
 * its state as a badge, a sentence, then whatever settles it (a quote, an upload). Only an item that needs attention
 * is tinted; one that is fine stays plain, so it does not compete with the task.
 */
export function DossierCheck({
  title,
  status,
  tone,
  attention = false,
  description,
  quote,
  children,
}: {
  /** "Estimation du Service Budget", "Accord du Directeur Général" */
  title: string;
  /** Badge text: "Validée", "Réserve", "Requis", "Joint" */
  status: string;
  tone: 'success' | 'warning' | 'pending' | 'neutral';
  /** Tint the row: it blocks or weighs on the decision */
  attention?: boolean;
  description?: ReactNode;
  /** A comment quoted as written */
  quote?: string | null;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        'space-y-2 rounded-md border p-3 text-sm sm:p-4',
        attention && 'border-warning-border border-l-4 border-l-warning bg-warning-subtle'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{title}</p>
        <StatusBadge tone={tone}>{status}</StatusBadge>
      </div>
      {description && <p className="text-muted-foreground">{description}</p>}
      {quote && (
        <blockquote
          className={cn(
            'whitespace-pre-line break-words rounded-sm p-3 text-foreground',
            attention ? 'bg-card' : 'bg-muted-subtle'
          )}
        >
          {quote}
        </blockquote>
      )}
      {children}
    </section>
  );
}

export interface SequenceStep {
  label: string;
  done: boolean;
  /** Extra line under the label: who, or what it waits for */
  hint?: string;
}

/**
 * A short sequence the user goes through at one stage (sign → publish → transmit): what is done, the current step,
 * what comes after. The current step is the first one not done.
 */
export function StepSequence({ steps, label }: { steps: SequenceStep[]; label: string }) {
  const current = steps.findIndex(step => !step.done);
  return (
    <ol aria-label={label} className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr">
      {steps.map((step, index) => {
        const state = step.done ? 'done' : index === current ? 'current' : 'upcoming';
        return (
          <li
            key={step.label}
            aria-current={state === 'current' ? 'step' : undefined}
            className={cn(
              'flex min-w-0 items-start gap-2 rounded-md border p-2 text-sm',
              state === 'current' && 'border-primary-border bg-primary-subtle',
              state === 'upcoming' && 'text-muted-foreground'
            )}
          >
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums',
                state === 'done' && 'border-success bg-success text-success-foreground',
                state === 'current' && 'border-primary bg-primary text-primary-foreground'
              )}
              aria-hidden="true"
            >
              {state === 'done' ? <Check className="h-3 w-3" /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className={cn('block break-words', state === 'current' && 'font-semibold text-primary-text')}>
                {step.label}
                <span className="sr-only">
                  {state === 'done' ? ' (fait)' : state === 'current' ? ' (étape en cours)' : ' (à venir)'}
                </span>
              </span>
              {step.hint && <span className="block text-xs text-muted-foreground">{step.hint}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
