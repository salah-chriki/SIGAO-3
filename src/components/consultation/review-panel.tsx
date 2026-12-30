'use client';

import { useRef, useState } from 'react';
import { Paperclip, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { ConfirmStep, useConfirmStep } from '@/components/shared/confirm-step';
import { useToast } from '@/hooks/use-toast';
import { FeedbackStatusBadge, PriorityBadge } from './consultation-badges';
import {
  attachmentUrl,
  deleteFeedbackSubmission,
  getFeedbackItems,
  getFeedbackSubmission,
  reviewFeedbackItem,
  type FeedbackItem,
  type FeedbackSubmission,
} from '@/lib/consultation';
import { answerText, formatBytes, labelOf, visibleQuestions, type Questionnaire } from '@/lib/consultation-rules';
import { apiErrorMessage } from '@/lib/api-error';

const SAME = '__same__'; // « comme le participant »: no reviewer value
const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

function Detail({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'space-y-1 sm:col-span-2' : 'space-y-1'}>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-line break-words text-sm">{children}</dd>
    </div>
  );
}

/**
 * One point under review: everything the participant wrote (never editable here), who wrote it, the rest of their
 * contribution on demand, and the review fields. A save made from an outdated copy is refused by the API (409): the
 * panel says so and offers to reload the point.
 */
export function ReviewPanel({
  item,
  questionnaire,
  canDelete,
  onClose,
  onSaved,
  onDeleted,
}: {
  item: FeedbackItem;
  questionnaire: Questionnaire;
  canDelete: boolean;
  onClose: () => void;
  onSaved: (item: FeedbackItem) => void;
  onDeleted: () => void;
}) {
  const { toast } = useToast();
  const [current, setCurrent] = useState(item);
  const [status, setStatus] = useState(item.status);
  const [reviewPriority, setReviewPriority] = useState(item.reviewPriority ?? SAME);
  const [reviewTheme, setReviewTheme] = useState(item.reviewTheme ?? SAME);
  const [reviewStage, setReviewStage] = useState(item.reviewStage ?? SAME);
  const [duplicateRef, setDuplicateRef] = useState(item.duplicateOfReference ?? '');
  const [requirementRef, setRequirementRef] = useState(item.requirementRef ?? '');
  const [reviewNote, setReviewNote] = useState(item.reviewNote ?? '');
  const [publicNote, setPublicNote] = useState(item.publicNote ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<{ message: string; stale: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [submission, setSubmission] = useState<FeedbackSubmission | null>(null);
  const [submissionError, setSubmissionError] = useState(false);
  const deleteStep = useConfirmStep();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const fill = (i: FeedbackItem) => {
    setCurrent(i);
    setStatus(i.status);
    setReviewPriority(i.reviewPriority ?? SAME);
    setReviewTheme(i.reviewTheme ?? SAME);
    setReviewStage(i.reviewStage ?? SAME);
    setDuplicateRef(i.duplicateOfReference ?? '');
    setRequirementRef(i.requirementRef ?? '');
    setReviewNote(i.reviewNote ?? '');
    setPublicNote(i.publicNote ?? '');
  };
  const [filledWith, setFilledWith] = useState(item);
  if (filledWith !== item) {
    setFilledWith(item);
    fill(item);
  }

  const loadSubmission = () => {
    setSubmissionError(false);
    getFeedbackSubmission(current.submissionId)
      .then(setSubmission)
      .catch(() => setSubmissionError(true));
  };

  const reload = async () => {
    const page = await getFeedbackItems({ search: current.reference, pageSize: 5 }).catch(() => null);
    const fresh = page?.items.find(i => i.id === current.id);
    if (fresh) {
      fill(fresh);
      setSaveError(null);
    }
  };

  const save = async () => {
    const found: Record<string, string> = {};
    let duplicateOfId: string | null = null;
    if (status === 'DOUBLON') {
      const ref = duplicateRef.trim().toUpperCase();
      if (!ref) found['review-duplicate'] = 'Doublon de : indiquez la référence du point d’origine (CONS-AAAA-NNNN-N).';
      else if (ref === current.reference)
        found['review-duplicate'] = 'Doublon de : un point ne peut pas être le doublon de lui-même.';
      else {
        const page = await getFeedbackItems({ search: ref, pageSize: 50 }).catch(() => null);
        duplicateOfId = page?.items.find(i => i.reference === ref)?.id ?? null;
        if (!duplicateOfId) found['review-duplicate'] = `Doublon de : aucun point ne porte la référence ${ref}.`;
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusErrorSummary(summaryRef);
      return;
    }
    setSaving(true);
    setSaveError(null);
    const result = await reviewFeedbackItem(current.id, {
      status,
      reviewPriority: reviewPriority === SAME ? null : reviewPriority,
      reviewTheme: reviewTheme === SAME ? null : reviewTheme,
      reviewStage: reviewStage === SAME ? null : reviewStage,
      duplicateOfId,
      requirementRef: status === 'RETENU' || status === 'TRAITE' ? requirementRef : null,
      reviewNote,
      publicNote,
      rowVersion: current.rowVersion,
    });
    setSaving(false);
    if (!result.ok) {
      setSaveError({ message: apiErrorMessage(result.status, result.serverMessage), stale: result.status === 409 });
      return;
    }
    fill(result.data);
    onSaved(result.data);
    toast({
      title: 'Examen enregistré',
      description: `${result.data.reference} : ${labelOf(questionnaire.statuses, result.data.status)}.`,
    });
  };

  const remove = async () => {
    setDeleteError(null);
    const result = await deleteFeedbackSubmission(current.submissionId);
    if (!result.ok) {
      setDeleteError(apiErrorMessage(result.status, result.serverMessage));
      return;
    }
    toast({
      title: 'Contribution supprimée',
      description: `${current.submissionReference} et ses pièces jointes ont été supprimées.`,
    });
    onDeleted();
  };

  const selectField = (
    id: string,
    label: string,
    value: string,
    set: (v: string) => void,
    options: { value: string; label: string }[],
    sameLabel?: string
  ) => (
    <FormField id={id} label={label}>
      {control => (
        <Select value={value} onValueChange={set}>
          <SelectTrigger {...control}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sameLabel && <SelectItem value={SAME}>{sameLabel}</SelectItem>}
            {options.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );

  return (
    <Dialog open onOpenChange={o => !o && !deleteStep.pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl" {...deleteStep.contentProps}>
        {deleteStep.confirming ? (
          <ConfirmStep
            step={deleteStep}
            title={`Supprimer la contribution ${current.submissionReference} ?`}
            description="Tous ses points, réponses et pièces jointes seront supprimés définitivement. À réserver aux contenus abusifs. La suppression est inscrite au journal d’audit."
            variant="destructive"
            onConfirm={remove}
          >
            <dl className="space-y-3">
              <Detail label="Envoyée par">
                {current.authorName}, le {dateTime.format(new Date(current.submittedAt))}
              </Detail>
              <Detail label="Point ouvert">
                {current.reference} · {current.title}
              </Detail>
            </dl>
            {deleteError && (
              <Alert variant="destructive" className="mt-4">
                <AlertTitle>La contribution n’a pas été supprimée</AlertTitle>
                <AlertDescription>{deleteError}</AlertDescription>
              </Alert>
            )}
          </ConfirmStep>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="break-words">
                <span className="mr-2 font-mono text-sm text-muted-foreground">{current.reference}</span>
                {current.title}
              </DialogTitle>
              <DialogDescription>
                Envoyé le {dateTime.format(new Date(current.submittedAt))} par {current.authorName}
                {' · '}
                {labelOf(questionnaire.services, current.service)}
                {current.serviceOther ? ` (${current.serviceOther})` : ''}
                {current.function ? ` · ${current.function}` : ''}
                {current.directionName ? ` · ${current.directionName}` : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <FeedbackStatusBadge status={current.status} />
                <PriorityBadge priority={current.priority} />
                {current.reviewPriority && current.reviewPriority !== current.priority && (
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    examen : <PriorityBadge priority={current.reviewPriority} reviewed />
                  </span>
                )}
              </div>

              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Thème">{labelOf(questionnaire.themes, current.theme)}</Detail>
                <Detail label="Étape concernée">{labelOf(questionnaire.stages, current.stage)}</Detail>
                <Detail wide label="Situation actuelle">
                  {current.currentSituation}
                </Detail>
                <Detail wide label="Comportement attendu">
                  {current.expectedBehaviour}
                </Detail>
                <Detail label="Impact opérationnel">
                  {labelOf(questionnaire.impacts, current.impact)}
                  {current.impactDetail ? `\n${current.impactDetail}` : ''}
                </Detail>
                <Detail label="Exemple">{current.example || '—'}</Detail>
                <Detail label="Contact">
                  {current.mayContact
                    ? (current.authorEmail ?? 'Accepte d’être recontacté(e)')
                    : 'Ne souhaite pas être recontacté(e)'}
                </Detail>
                {current.attachments.length > 0 && (
                  <Detail label="Pièces jointes">
                    <ul className="space-y-1">
                      {current.attachments.map(a => (
                        <li key={a.id}>
                          <a
                            href={attachmentUrl(a.id)}
                            className="inline-flex items-center gap-1 text-primary-text underline underline-offset-2"
                          >
                            <Paperclip className="size-3" aria-hidden="true" />
                            {a.fileName}
                          </a>{' '}
                          <span className="text-muted-foreground">({formatBytes(a.size)})</span>
                        </li>
                      ))}
                    </ul>
                  </Detail>
                )}
              </dl>

              <section aria-labelledby="review-submission" className="space-y-3 rounded-md border p-4">
                <div className="flex items-center justify-between gap-4">
                  <h3 id="review-submission" className="text-sm font-medium">
                    Contribution {current.submissionReference}
                  </h3>
                  {!submission && (
                    <Button type="button" variant="outline" size="sm" onClick={loadSubmission}>
                      Voir les autres réponses
                    </Button>
                  )}
                </div>
                {submissionError && (
                  <p className="text-sm text-destructive">La contribution n’a pas pu être chargée. Réessayez.</p>
                )}
                {submission && (
                  <SubmissionAnswers submission={submission} questionnaire={questionnaire} currentItemId={current.id} />
                )}
              </section>

              <form
                noValidate
                aria-labelledby="review-form-title"
                className="space-y-4 rounded-md border border-primary-border p-4"
                onSubmit={e => {
                  e.preventDefault();
                  void save();
                }}
              >
                <h3 id="review-form-title" className="font-medium">
                  Examen
                </h3>
                <p className="text-sm text-muted-foreground">
                  « Retenu comme exigence » qualifie le besoin pour la suite du projet : cela ne modifie pas
                  l’application.
                </p>
                <ErrorSummary ref={summaryRef} errors={errors} />
                <div className="grid gap-4 sm:grid-cols-2">
                  {selectField('review-status', 'Statut', status, setStatus, questionnaire.statuses)}
                  {selectField(
                    'review-priority',
                    'Priorité après examen',
                    reviewPriority,
                    setReviewPriority,
                    questionnaire.priorities,
                    'Celle du participant'
                  )}
                  {selectField(
                    'review-theme',
                    'Thème après examen',
                    reviewTheme,
                    setReviewTheme,
                    questionnaire.themes,
                    'Celui du participant'
                  )}
                  {selectField(
                    'review-stage',
                    'Étape après examen',
                    reviewStage,
                    setReviewStage,
                    questionnaire.stages,
                    'Celle du participant'
                  )}
                  {status === 'DOUBLON' && (
                    <FormField
                      id="review-duplicate"
                      label="Doublon de"
                      hint="Référence du point d’origine, par exemple CONS-2026-0012-1."
                      error={errors['review-duplicate']}
                      required
                    >
                      <Input value={duplicateRef} onChange={e => setDuplicateRef(e.target.value)} autoComplete="off" />
                    </FormField>
                  )}
                  {(status === 'RETENU' || status === 'TRAITE') && (
                    <FormField id="review-requirement" label="N° d’exigence" hint="Facultatif, par exemple EX-012.">
                      <Input
                        value={requirementRef}
                        maxLength={40}
                        onChange={e => setRequirementRef(e.target.value)}
                        autoComplete="off"
                      />
                    </FormField>
                  )}
                </div>
                <FormField
                  id="review-note"
                  label="Note interne"
                  hint="Visible des seules personnes qui examinent les contributions."
                >
                  <Textarea
                    rows={3}
                    maxLength={2000}
                    value={reviewNote}
                    onChange={e => setReviewNote(e.target.value)}
                  />
                </FormField>
                <FormField
                  id="review-public-note"
                  label="Réponse au participant"
                  hint="Facultatif : affichée au participant dans « Mes contributions »."
                >
                  <Textarea
                    rows={2}
                    maxLength={1000}
                    value={publicNote}
                    onChange={e => setPublicNote(e.target.value)}
                  />
                </FormField>
                {current.reviewedAt && (
                  <p className="text-xs text-muted-foreground">
                    Dernier examen le {dateTime.format(new Date(current.reviewedAt))}
                    {current.reviewedByName ? ` par ${current.reviewedByName}` : ''}.
                  </p>
                )}
                {saveError && (
                  <Alert variant="destructive">
                    <AlertTitle>L’examen n’a pas été enregistré</AlertTitle>
                    <AlertDescription className="space-y-2">
                      <p>{saveError.message}</p>
                      {saveError.stale && (
                        <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
                          Recharger le point
                        </Button>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
                <DialogFooter className="items-stretch sm:items-center sm:justify-between">
                  {canDelete ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-destructive"
                      {...deleteStep.triggerProps}
                      onClick={() => {
                        setDeleteError(null); // not the failure of an earlier try
                        deleteStep.triggerProps.onClick();
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                      Supprimer la contribution
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button type="button" variant="outline" onClick={onClose}>
                      Fermer
                    </Button>
                    <Button type="submit" loading={saving}>
                      Enregistrer l’examen
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The participant's whole contribution: their answers, step by step, and their other points. */
function SubmissionAnswers({
  submission,
  questionnaire,
  currentItemId,
}: {
  submission: FeedbackSubmission;
  questionnaire: Questionnaire;
  currentItemId: string;
}) {
  const others = submission.items.filter(i => i.id !== currentItemId);
  return (
    <div className="space-y-4 text-sm">
      {questionnaire.steps.map(step => {
        const questions = visibleQuestions(questionnaire, step.key, submission.answers).filter(
          q => submission.answers[q.key]
        );
        if (questions.length === 0) return null;
        return (
          <div key={step.key} className="space-y-2">
            <p className="font-medium">{step.title}</p>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {questions.map(q => (
                <Detail key={q.key} label={q.label}>
                  {answerText(q, submission.answers[q.key])}
                </Detail>
              ))}
            </dl>
          </div>
        );
      })}
      {others.length > 0 && (
        <div className="space-y-2">
          <p className="font-medium">Autres points de cette contribution</p>
          <ul className="list-disc space-y-1 pl-5">
            {others.map(i => (
              <li key={i.id}>
                <span className="font-mono text-xs">{i.reference}</span> {i.title}
              </li>
            ))}
          </ul>
        </div>
      )}
      {submission.questionnaireVersion !== questionnaire.version && (
        <p className="text-muted-foreground">
          Réponses à la version {submission.questionnaireVersion} du questionnaire.
        </p>
      )}
    </div>
  );
}
