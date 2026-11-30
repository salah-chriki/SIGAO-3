'use client';

/**
 * Per-version reviews in the documents section (document versions, step 5): the state badge, the reviewer's decision,
 * the points a decision raises with the editor's answers, and declaring a missing piece. The server checks every rule;
 * these parts only say them before the click.
 */

import * as React from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DECISION_OPTIONS,
  FINDING_CATEGORIES,
  MIN_TEXT,
  REVIEW_BADGES,
  type ReviewDecision,
  type ReviewFinding,
  type ReviewState,
} from '@/lib/document-review';
import type { FindingDraft } from '@/hooks/use-dao-reviews';
import { formatDate } from './file-kinds';
import { cn } from '@/lib/utils';

export function ReviewBadge({ state, className }: { state: ReviewState | 'superseded'; className?: string }) {
  const badge = REVIEW_BADGES[state];
  return (
    <StatusBadge tone={badge.tone} icon={badge.icon} className={className}>
      {badge.label}
    </StatusBadge>
  );
}

const KIND_LABEL: Record<ReviewFinding['kind'], string> = {
  motif: 'Motif',
  reserve: 'Réserve',
  missing: 'Pièce manquante',
};

/**
 * The open points of a piece (or the dossier's missing pieces). The editor answers once the next version (or the
 * piece) is in; before that, the line says what to do.
 */
export function FindingsList({
  findings,
  answerable,
  waitingFor,
  onAnswer,
  actionFor,
  className,
}: {
  findings: ReviewFinding[];
  /** whether the user may answer this point now */
  answerable: (f: ReviewFinding) => boolean;
  /** what the editor must do first, when they can't answer yet (null: not the editor) */
  waitingFor: (f: ReviewFinding) => string | null;
  onAnswer: (f: ReviewFinding, text: string) => Promise<string | null>;
  /** what the user can do right there before answering (e.g. upload the next version) */
  actionFor?: (f: ReviewFinding) => React.ReactNode;
  className?: string;
}) {
  if (findings.length === 0) return null;
  return (
    <ul className={cn('mt-2 space-y-2', className)} aria-label="Points à traiter">
      {findings.map(f => (
        <FindingItem
          key={f.id}
          finding={f}
          answerable={answerable(f)}
          waitingFor={waitingFor(f)}
          action={actionFor?.(f)}
          onAnswer={onAnswer}
        />
      ))}
    </ul>
  );
}

function FindingItem({
  finding,
  answerable,
  waitingFor,
  action,
  onAnswer,
}: {
  finding: ReviewFinding;
  answerable: boolean;
  waitingFor: string | null;
  action?: React.ReactNode;
  onAnswer: (f: ReviewFinding, text: string) => Promise<string | null>;
}) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const blocking = finding.kind !== 'reserve';
  return (
    <li
      className={cn(
        'rounded-md border-l-4 bg-muted px-3 py-2 text-sm leading-5',
        blocking ? 'border-l-destructive' : 'border-l-warning'
      )}
    >
      <p className="font-medium">
        {KIND_LABEL[finding.kind]} · {finding.categoryLabel}
        {finding.reference && <span className="font-normal text-muted-foreground"> · {finding.reference}</span>}
      </p>
      <p className="break-words [overflow-wrap:anywhere]">{finding.text}</p>
      <p className="text-xs text-muted-foreground">
        {finding.createdByName ?? 'Validateur'}
        {finding.version ? ` · version ${finding.version}` : ''}
        {formatDate(finding.at) && ` · ${formatDate(finding.at)}`}
      </p>
      {waitingFor && !answerable && <p className="mt-1 text-xs font-medium text-warning-text">{waitingFor}</p>}
      {!answerable && action && <div className="mt-2">{action}</div>}
      {answerable && !open && (
        <Button size="sm" variant="outline" className="mt-2 h-8" onClick={() => setOpen(true)}>
          Répondre
        </Button>
      )}
      {answerable && open && (
        <form
          className="mt-2 grid gap-2"
          onSubmit={async e => {
            e.preventDefault();
            if (text.trim().length < MIN_TEXT) return setError(`Écrivez au moins ${MIN_TEXT} caractères.`);
            setBusy(true);
            const failure = await onAnswer(finding, text.trim());
            setBusy(false);
            if (failure) setError(failure);
          }}
        >
          <FormField label="Ce qui a été corrigé" hint={`${MIN_TEXT} caractères au moins.`} error={error ?? undefined} required>
            <Textarea
              autoFocus
              value={text}
              maxLength={2000}
              onChange={e => (setText(e.target.value), setError(null))}
              rows={2}
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={busy}>
              Enregistrer la réponse
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => (setOpen(false), setError(null))}>
              Annuler
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** One point being written in the decision dialog. */
interface DraftRow extends FindingDraft {
  key: number;
}

/** The reviewer's decision on the current version of a piece. */
export function ReviewDialog({
  docName,
  version,
  current,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  docName: string;
  version: number;
  current?: ReviewDecision | null;
  onCancel: () => void;
  onConfirm: (decision: ReviewDecision, findings: FindingDraft[], note?: string) => Promise<string | null>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const [decision, setDecision] = React.useState<ReviewDecision | ''>(current ?? '');
  const [rows, setRows] = React.useState<DraftRow[]>([]);
  const [note, setNote] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [showErrors, setShowErrors] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const nextKey = React.useRef(1);
  const needsPoints = decision === 'rejected' || decision === 'approved_with_reservations';
  const pointName = decision === 'rejected' ? 'motif' : 'réserve';

  // a decision that needs points starts with one empty point to fill; « conforme » has none
  React.useEffect(() => {
    if (needsPoints && rows.length === 0) setRows([{ key: nextKey.current++, category: 'incomplete', text: '' }]);
    if (!needsPoints && rows.length > 0) setRows([]);
  }, [needsPoints, rows.length]);

  const rowError = (r: DraftRow) => (r.text.trim().length < MIN_TEXT ? `Écrivez au moins ${MIN_TEXT} caractères.` : undefined);

  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <form
        className="grid gap-4"
        onSubmit={async e => {
          e.preventDefault();
          setShowErrors(true);
          setError(null);
          if (!decision) {
            document.getElementById('decision-approved')?.focus();
            return;
          }
          if (needsPoints && (rows.length === 0 || rows.some(rowError))) return;
          setBusy(true);
          const failure = await onConfirm(
            decision,
            rows.map(({ category, reference, text }) => ({ category, reference: reference?.trim() || undefined, text: text.trim() })),
            note.trim() || undefined
          );
          setBusy(false);
          setError(failure);
        }}
      >
        <DialogHeader>
          <DialogTitle className="break-words [overflow-wrap:anywhere]">
            Décision sur « {docName} » (version {version})
          </DialogTitle>
          <DialogDescription>
            La décision porte sur cette version seulement : une nouvelle version devra être examinée à nouveau.
          </DialogDescription>
        </DialogHeader>

        <fieldset className="grid gap-2" aria-describedby={showErrors && !decision ? 'decision-error' : undefined}>
          <legend className="mb-1 text-sm font-medium">
            Décision <span className="text-destructive" aria-hidden>*</span>
          </legend>
          {showErrors && !decision && (
            <p id="decision-error" className="flex items-center gap-1 text-sm font-medium text-destructive">
              <AlertCircle className="h-4 w-4" aria-hidden /> Choisissez une décision.
            </p>
          )}
          <RadioGroup value={decision} onValueChange={v => (setDecision(v as ReviewDecision), setError(null))}>
            {DECISION_OPTIONS.map(o => (
              <Label
                key={o.value}
                htmlFor={`decision-${o.value}`}
                className="flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 font-normal has-[:checked]:border-primary"
              >
                <RadioGroupItem id={`decision-${o.value}`} value={o.value} className="mt-1" />
                <span>
                  <span className="flex items-center gap-2 font-medium">
                    <ReviewBadge state={o.value} />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{o.hint}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>

        {needsPoints && (
          <div className="grid gap-3">
            <p className="text-sm font-medium">
              {decision === 'rejected' ? 'Motifs de non-conformité' : 'Réserves'} (au moins un)
            </p>
            {rows.map((r, i) => {
              const title = `${pointName === 'motif' ? 'Motif' : 'Réserve'}${rows.length > 1 ? ` ${i + 1}` : ''}`;
              return (
                <div key={r.key} className="grid gap-4 rounded-md border bg-muted-subtle p-4">
                  {/* what the point says comes first: category and reference only qualify it */}
                  <FormField
                    label={title}
                    hint={`Ce qui doit être corrigé, en ${MIN_TEXT} caractères au moins.`}
                    required
                    error={showErrors ? rowError(r) : undefined}
                  >
                    <Textarea
                      rows={3}
                      maxLength={2000}
                      value={r.text}
                      onChange={e => setRows(rs => rs.map(x => (x.key === r.key ? { ...x, text: e.target.value } : x)))}
                    />
                  </FormField>
                  {/* the category labels are long: give the select the wider column; no hint below either field,
                      so both controls and labels stay on one line */}
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <FormField label="Catégorie">
                      {control => (
                        <Select
                          value={r.category}
                          onValueChange={v => setRows(rs => rs.map(x => (x.key === r.key ? { ...x, category: v } : x)))}
                        >
                          <SelectTrigger {...control}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FINDING_CATEGORIES.map(c => (
                              <SelectItem key={c.value} value={c.value}>
                                {c.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </FormField>
                    <FormField label="Référence (facultatif)">
                      <Input
                        value={r.reference ?? ''}
                        maxLength={200}
                        placeholder="Article, section ou page"
                        onChange={e => setRows(rs => rs.map(x => (x.key === r.key ? { ...x, reference: e.target.value } : x)))}
                      />
                    </FormField>
                  </div>
                  {rows.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="justify-self-start text-destructive hover:text-destructive"
                      onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))}
                    >
                      <Trash2 aria-hidden /> Retirer « {title} »
                    </Button>
                  )}
                </div>
              );
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() => setRows(rs => [...rs, { key: nextKey.current++, category: 'incomplete', text: '' }])}
            >
              <Plus /> Ajouter un {pointName}
            </Button>
          </div>
        )}

        <FormField label="Note (facultatif)">
          <Textarea rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} />
        </FormField>

        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden /> {error}
          </p>
        )}
        {/* the dialog scrolls with several points: its buttons stay in view */}
        <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-card px-6 pb-6 pt-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Enregistrer la décision
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** Declare a piece the dossier lacks (a return for correction names a rejected piece or a missing one). */
export function MissingPieceDialog({
  pieceLabel,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  pieceLabel: string;
  onCancel: () => void;
  onConfirm: (text: string, reference?: string) => Promise<string | null>;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const [text, setText] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
      <form
        className="grid gap-4"
        onSubmit={async e => {
          e.preventDefault();
          if (text.trim().length < MIN_TEXT) return setError(`Écrivez au moins ${MIN_TEXT} caractères.`);
          setBusy(true);
          const failure = await onConfirm(text.trim(), reference.trim() || undefined);
          setBusy(false);
          setError(failure);
        }}
      >
        <DialogHeader>
          <DialogTitle>Signaler une pièce manquante : {pieceLabel}</DialogTitle>
          <DialogDescription>
            Le dossier pourra être renvoyé pour correction ; il ne repartira qu’une fois la pièce ajoutée.
          </DialogDescription>
        </DialogHeader>
        <FormField label="Ce qui est attendu" hint={`${MIN_TEXT} caractères au moins.`} required error={error ?? undefined}>
          <Textarea rows={3} maxLength={2000} value={text} onChange={e => (setText(e.target.value), setError(null))} />
        </FormField>
        <FormField label="Référence (facultatif)">
          <Input
            maxLength={200}
            placeholder="Article, section ou page"
            value={reference}
            onChange={e => setReference(e.target.value)}
          />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" loading={busy}>
            Signaler la pièce manquante
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
