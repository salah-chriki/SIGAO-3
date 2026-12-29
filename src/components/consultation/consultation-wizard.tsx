'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Paperclip, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ErrorSummary, focusErrorSummary } from '@/components/ui/error-summary';
import { DraftRestoreBanner, DraftSavedStatus } from '@/components/shared/form-draft-notice';
import { useFormDraft } from '@/hooks/use-form-draft';
import { useUnsavedChangesWarning } from '@/hooks/use-unsaved-changes-warning';
import { QuestionField } from './question-field';
import { PointDialog, emptyPoint } from './point-dialog';
import { PriorityBadge } from './consultation-badges';
import {
  answerText,
  keptAnswers,
  labelOf,
  questionFieldId,
  serviceOf,
  stepErrors,
  visibleQuestions,
  type Answers,
  type DraftItem,
  type Questionnaire,
  type QuestionnaireStep,
} from '@/lib/consultation-rules';
import { submitContribution, type ConsultationSubmitted } from '@/lib/consultation';
import { cn } from '@/lib/utils';

const DRAFT_VERSION = 1;
// CardTitle's look on an h2: the card titles are the page's second level (the h1 is the page header)
const CARD_HEADING = 'min-w-0 break-words text-lg font-semibold focus:outline-none';
const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

/** What the browser keeps of a contribution being written (files cannot be kept). */
interface WizardDraft {
  answers: Answers;
  items: Omit<DraftItem, 'files'>[];
  position: number;
  submissionKey: string;
}

type ServerError = { stepIndex: number; message: string };

/**
 * The questionnaire, one step per screen: introduction, the steps served by the API, then a summary to check
 * before sending. Answers stay in this browser as a draft until they are sent (lib/form-drafts); only the server
 * keeps a contribution. The submission key is chosen once per contribution, so a second click or a retry after a
 * lost answer never records it twice.
 */
export function ConsultationWizard({
  questionnaire,
  onSubmitted,
}: {
  questionnaire: Questionnaire;
  onSubmitted: () => void;
}) {
  const steps = questionnaire.steps;
  const reviewPosition = steps.length + 1;
  const [position, setPosition] = useState(0); // 0 = introduction, 1..n = steps, n+1 = summary
  const [answers, setAnswers] = useState<Answers>(() => ({ 'profil.service': [questionnaire.defaultService] }));
  const [items, setItems] = useState<DraftItem[]>([]);
  const [submissionKey, setSubmissionKey] = useState(newKey);
  const [shownErrors, setShownErrors] = useState(false);
  const [editing, setEditing] = useState<DraftItem | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<ServerError[]>([]);
  const [result, setResult] = useState<ConsultationSubmitted | null>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const draftValue = useMemo<WizardDraft>(
    () => ({ answers, items: items.map(({ files: _files, ...rest }) => rest), position, submissionKey }),
    [answers, items, position, submissionKey]
  );
  const draft = useFormDraft<WizardDraft>({
    formId: 'consultation',
    value: draftValue,
    version: DRAFT_VERSION,
    enabled: !result,
    isEmpty: v => v.position === 0 && v.items.length === 0,
  });
  useUnsavedChangesWarning(!result && (position > 0 || items.length > 0));

  const step: QuestionnaireStep | undefined =
    position >= 1 && position <= steps.length ? steps[position - 1] : undefined;
  const errors = useMemo(
    () => (step ? stepErrors(questionnaire, step, answers, items) : {}),
    [questionnaire, step, answers, items]
  );

  const goTo = useCallback((next: number) => {
    setPosition(next);
    setShownErrors(false);
    // the new step's title takes focus: screen readers announce it, the page scrolls to it
    requestAnimationFrame(() => {
      headingRef.current?.focus();
      headingRef.current?.scrollIntoView({ block: 'start' });
    });
  }, []);

  const next = () => {
    if (step && Object.keys(errors).length > 0) {
      setShownErrors(true);
      focusErrorSummary(summaryRef);
      return;
    }
    goTo(position + 1);
  };

  const setAnswer = (key: string, values: string[]) => setAnswers(a => ({ ...a, [key]: values }));

  const savePoint = (point: DraftItem) => {
    setItems(list =>
      list.some(i => i.localId === point.localId)
        ? list.map(i => (i.localId === point.localId ? point : i))
        : [...list, point]
    );
    setEditing(null);
  };

  const send = async () => {
    // a ref, not the state: two clicks in the same instant both see `sending` still false
    if (sendingRef.current) return;
    // every step again, in case a change of service or answer made an earlier one incomplete
    const firstInvalid = steps.findIndex(s => Object.keys(stepErrors(questionnaire, s, answers, items)).length > 0);
    if (firstInvalid >= 0) {
      goTo(firstInvalid + 1);
      setShownErrors(true);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    setServerErrors([]);
    const outcome = await submitContribution(submissionKey, keptAnswers(questionnaire, answers), items);
    sendingRef.current = false;
    setSending(false);
    if (outcome.ok) {
      draft.clear();
      setResult(outcome.data);
      onSubmitted();
      requestAnimationFrame(() => headingRef.current?.focus());
      return;
    }
    setSendError(outcome.message);
    setServerErrors(
      Object.entries(outcome.fieldErrors).map(([id, message]) => ({
        stepIndex: stepOfField(id, questionnaire, items),
        message,
      }))
    );
  };

  const restoreDraft = (value: WizardDraft) => {
    setAnswers(value.answers);
    setItems(value.items.map(i => ({ ...i, files: [] })));
    setSubmissionKey(value.submissionKey || newKey());
    goTo(Math.min(value.position, reviewPosition));
  };

  const startOver = () => {
    setResult(null);
    setAnswers({ 'profil.service': [questionnaire.defaultService] });
    setItems([]);
    setSubmissionKey(newKey());
    goTo(0);
  };

  if (result) return <Confirmation result={result} onAnother={startOver} headingRef={headingRef} />;

  const stepItems = step ? items.filter(i => i.step === step.key) : [];
  const service = serviceOf(answers);
  const serviceStages = service ? (questionnaire.serviceStages[service] ?? []) : [];
  const totalFiles = items.reduce((n, i) => n + i.files.length, 0);

  return (
    <div className="space-y-6">
      <DraftRestoreBanner draft={draft} onRestore={restoreDraft} hasFiles />

      <Progress steps={steps} position={position} />

      <Card>
        <CardHeader>
          <h2 ref={headingRef} tabIndex={-1} className={CARD_HEADING}>
            {position === 0 ? 'Avant de commencer' : step ? step.title : 'Récapitulatif avant envoi'}
          </h2>
          {step && <CardDescription>{step.intro}</CardDescription>}
          {position === reviewPosition && (
            <CardDescription>
              Vérifiez vos réponses. Vous pouvez revenir sur chaque étape avant d’envoyer votre contribution.
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {position === 0 && <Introduction questionnaire={questionnaire} />}

          {step && (
            <>
              <ErrorSummary ref={summaryRef} errors={shownErrors ? errors : {}} />

              {step.key === 'circuit' && service && (
                <div className="rounded-md border p-4">
                  <p className="text-sm font-medium">Les étapes de votre service dans SIGAO</p>
                  {serviceStages.length > 0 ? (
                    <ol className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      {serviceStages.map((s, i) => (
                        <li key={s} className="flex items-center gap-2">
                          <span className="rounded-sm border bg-card px-2 py-1">
                            {labelOf(questionnaire.stages, s)}
                          </span>
                          {i < serviceStages.length - 1 && (
                            <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      SIGAO s’arrête à la contractualisation : le paiement et l’exécution se font hors de l’application.
                    </p>
                  )}
                </div>
              )}

              {step.key === 'profil' && (
                <p className="text-sm text-muted-foreground">
                  Vous répondez en tant que{' '}
                  <span className="font-medium text-foreground">{questionnaire.userName}</span>
                  {questionnaire.directionName ? ` (${questionnaire.directionName})` : ''}. Votre nom et votre service
                  seront visibles des personnes chargées d’examiner les contributions.
                </p>
              )}

              {visibleQuestions(questionnaire, step.key, answers).map(q => (
                <QuestionField
                  key={q.key}
                  question={q}
                  values={answers[q.key]}
                  onChange={values => setAnswer(q.key, values)}
                  error={shownErrors ? errors[questionFieldId(q.key)] : undefined}
                />
              ))}

              {step.defaultTheme && (
                <PointsSection
                  step={step}
                  items={stepItems}
                  questionnaire={questionnaire}
                  error={shownErrors ? errors[`points-${step.key}`] : undefined}
                  canAdd={items.length < questionnaire.limits.maxItems}
                  onAdd={() => setEditing(emptyPoint(step.key, step.defaultTheme!))}
                  onEdit={setEditing}
                  onRemove={point => setItems(list => list.filter(i => i.localId !== point.localId))}
                />
              )}
            </>
          )}

          {position === reviewPosition && (
            <Review
              questionnaire={questionnaire}
              answers={answers}
              items={items}
              onEditStep={index => goTo(index + 1)}
            />
          )}

          {position === reviewPosition && sendError && (
            <Alert variant="destructive" id="consultation-submit">
              <AlertTitle>La contribution n’a pas été envoyée</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{sendError}</p>
                {serverErrors.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5">
                    {serverErrors.map((e, i) => (
                      <li key={i}>
                        {e.message}{' '}
                        {e.stepIndex >= 0 && (
                          <button
                            type="button"
                            className="underline underline-offset-2"
                            onClick={() => goTo(e.stepIndex + 1)}
                          >
                            Aller à l’étape « {steps[e.stepIndex].title} »
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>

        <CardFooter className="flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
            {position > 0 && (
              <Button type="button" variant="outline" onClick={() => goTo(position - 1)} disabled={sending}>
                <ArrowLeft aria-hidden="true" />
                Précédent
              </Button>
            )}
            <DraftSavedStatus savedAt={draft.savedAt} />
          </div>
          {position === 0 && (
            <Button type="button" onClick={() => goTo(1)} disabled={!questionnaire.open}>
              Commencer
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
          {step && (
            <Button type="button" onClick={next}>
              {position === steps.length ? 'Vérifier mes réponses' : 'Suivant'}
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
          {position === reviewPosition && (
            <Button type="button" onClick={send} loading={sending} disabled={sending || !questionnaire.open}>
              <Send aria-hidden="true" />
              {sending
                ? 'Envoi en cours…'
                : `Envoyer ma contribution${totalFiles ? ` (${totalFiles} fichier${totalFiles > 1 ? 's' : ''})` : ''}`}
            </Button>
          )}
        </CardFooter>
      </Card>

      {editing && (
        <PointDialog
          open
          initial={editing}
          questionnaire={questionnaire}
          stepTitle={steps.find(s => s.key === editing.step)?.title ?? ''}
          onSave={savePoint}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** The step a server error points at: its question's step, its point's step, or none. */
function stepOfField(fieldId: string, questionnaire: Questionnaire, items: DraftItem[]): number {
  const point = /^point-(\d+)$/.exec(fieldId);
  if (point) return questionnaire.steps.findIndex(s => s.key === items[Number(point[1])]?.step);
  const points = /^points-(.+)$/.exec(fieldId);
  if (points) return questionnaire.steps.findIndex(s => s.key === points[1]);
  const question = questionnaire.questions.find(q => questionFieldId(q.key) === fieldId);
  return question ? questionnaire.steps.findIndex(s => s.key === question.step) : -1;
}

function Progress({ steps, position }: { steps: QuestionnaireStep[]; position: number }) {
  const total = steps.length + 1; // the steps and the summary
  const current = Math.min(Math.max(position, 0), total);
  const label = position === 0 ? 'Introduction' : position > steps.length ? 'Récapitulatif' : steps[position - 1].title;
  return (
    <section aria-label="Progression du questionnaire" className="space-y-3">
      <p className="text-sm font-medium">
        {position === 0 ? 'Introduction' : `Étape ${current} sur ${total} · ${label}`}
      </p>
      <div
        role="progressbar"
        aria-label="Avancement"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={current}
        aria-valuetext={`Étape ${current} sur ${total}`}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-primary-text">Étapes du questionnaire</summary>
        <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          {[...steps.map(s => s.title), 'Récapitulatif'].map((title, i) => (
            <li
              key={title}
              aria-current={i + 1 === position ? 'step' : undefined}
              className={cn(
                i + 1 === position && 'font-semibold text-foreground',
                i + 1 < position && 'text-foreground'
              )}
            >
              {i + 1 < position && <CheckCircle2 className="mr-1 inline size-3 text-success" aria-hidden="true" />}
              {i + 1}. {title}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function Introduction({ questionnaire }: { questionnaire: Questionnaire }) {
  const closes = questionnaire.closesAt
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(
        new Date(new Date(questionnaire.closesAt).getTime() - 1)
      )
    : null;
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <p>
        Avant la mise en production de SIGAO, l’ONSSA consulte les services qui l’utiliseront : service technique,
        service des marchés, service budget, contrôleur d’État et services associés. Votre expérience permet de repérer
        ce qui manque ou ce qui doit être corrigé : étapes du circuit, informations, documents, fonctionnalités, suivi
        des délais et ergonomie.
      </p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Le questionnaire compte {questionnaire.steps.length} étapes courtes, puis un récapitulatif ; comptez 10 à 15
          minutes.
        </li>
        <li>Les questions s’adaptent à votre service. Celles marquées d’un astérisque (*) sont obligatoires.</li>
        <li>
          À chaque étape, vous pouvez signaler un ou plusieurs <span className="font-medium">points</span> : la
          situation actuelle, ce que vous attendez, l’étape concernée, l’impact, un exemple, une priorité et, si besoin,
          des captures d’écran.
        </li>
        <li>
          Vos réponses sont gardées sur cet appareil tant qu’elles ne sont pas envoyées : vous pouvez reprendre plus
          tard.
        </li>
        <li>N’indiquez pas de données personnelles ni de données confidentielles des soumissionnaires.</li>
      </ul>
      <Alert variant="info">
        <Info className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Ce que deviennent vos réponses</AlertTitle>
        <AlertDescription>
          Chaque point est examiné, puis classé : retenu comme exigence, hors périmètre, doublon ou traité. Une
          contribution ne modifie jamais l’application par elle-même. Vous suivez la suite donnée à vos points dans «
          Mes contributions ».
          {closes && ` La consultation est ouverte jusqu’au ${closes} inclus.`}
        </AlertDescription>
      </Alert>
      {!questionnaire.open && (
        <Alert variant="warning">
          <AlertTitle>La consultation est close</AlertTitle>
          <AlertDescription>Les contributions ne sont plus acceptées.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function PointsSection({
  step,
  items,
  questionnaire,
  error,
  canAdd,
  onAdd,
  onEdit,
  onRemove,
}: {
  step: QuestionnaireStep;
  items: DraftItem[];
  questionnaire: Questionnaire;
  error?: string;
  canAdd: boolean;
  onAdd: () => void;
  onEdit: (item: DraftItem) => void;
  onRemove: (item: DraftItem) => void;
}) {
  return (
    <section
      id={`points-${step.key}`}
      tabIndex={-1}
      aria-labelledby={`points-${step.key}-title`}
      className={cn('space-y-3 rounded-md border p-4 focus:outline-none', error && 'border-destructive')}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 id={`points-${step.key}-title`} className="font-medium">
            Points à signaler
          </h3>
          <p className="text-sm text-muted-foreground">
            {items.length === 0
              ? 'Rien à signaler pour cette étape ? Passez à la suite.'
              : `${items.length} point${items.length > 1 ? 's' : ''} pour cette étape.`}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd} disabled={!canAdd}>
          <Plus aria-hidden="true" />
          Ajouter un point
        </Button>
      </div>
      {!canAdd && (
        <p className="text-sm text-muted-foreground">
          Vous avez atteint le nombre maximal de points ({questionnaire.limits.maxItems}).
        </p>
      )}
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map(item => (
            <li
              key={item.localId}
              className="flex flex-col gap-2 rounded-md border bg-card p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words text-sm font-medium">{item.title}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <PriorityBadge priority={item.priority} />
                  <span>{labelOf(questionnaire.themes, item.theme)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{labelOf(questionnaire.stages, item.stage)}</span>
                  {item.files.length > 0 && (
                    <span className="flex items-center gap-1">
                      <Paperclip className="size-3" aria-hidden="true" />
                      {item.files.length} fichier{item.files.length > 1 ? 's' : ''}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onEdit(item)}
                  aria-label={`Modifier le point « ${item.title} »`}
                >
                  <Pencil aria-hidden="true" />
                  Modifier
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(item)}
                  aria-label={`Supprimer le point « ${item.title} »`}
                >
                  <Trash2 aria-hidden="true" />
                  Supprimer
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Review({
  questionnaire,
  answers,
  items,
  onEditStep,
}: {
  questionnaire: Questionnaire;
  answers: Answers;
  items: DraftItem[];
  onEditStep: (index: number) => void;
}) {
  return (
    <div className="space-y-6">
      {questionnaire.steps.map((step, index) => {
        const questions = visibleQuestions(questionnaire, step.key, answers);
        const stepItems = items.filter(i => i.step === step.key);
        return (
          <section
            key={step.key}
            aria-labelledby={`review-${step.key}`}
            className="space-y-3 border-b pb-6 last:border-b-0 last:pb-0"
          >
            <div className="flex items-center justify-between gap-4">
              <h3 id={`review-${step.key}`} className="font-medium">
                {index + 1}. {step.title}
              </h3>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="px-0"
                onClick={() => onEditStep(index)}
                aria-label={`Modifier l’étape « ${step.title} »`}
              >
                <Pencil aria-hidden="true" />
                Modifier
              </Button>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
              {questions.map(q => (
                <div key={q.key} className="space-y-1">
                  <dt className="text-muted-foreground">{q.label}</dt>
                  <dd className="whitespace-pre-line break-words">{answerText(q, answers[q.key])}</dd>
                </div>
              ))}
            </dl>
            {stepItems.length > 0 && (
              <ul className="space-y-2">
                {stepItems.map(item => (
                  <li key={item.localId} className="space-y-1 rounded-md border p-3 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {item.title} <PriorityBadge priority={item.priority} />
                    </p>
                    <p className="text-muted-foreground">
                      {labelOf(questionnaire.themes, item.theme)} · {labelOf(questionnaire.stages, item.stage)} ·{' '}
                      {labelOf(questionnaire.impacts, item.impact)}
                      {item.files.length > 0 && ` · ${item.files.map(f => f.name).join(', ')}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Confirmation({
  result,
  onAnother,
  headingRef,
}: {
  result: ConsultationSubmitted;
  onAnother: () => void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const at = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(
    new Date(result.submittedAt)
  );
  return (
    <Card>
      <CardHeader>
        <h2 ref={headingRef} tabIndex={-1} className={cn(CARD_HEADING, 'flex items-center gap-2')}>
          <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
          Contribution reçue
        </h2>
        <CardDescription>Merci pour votre participation.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <dt className="text-muted-foreground">Référence</dt>
            <dd className="font-mono text-base font-semibold">{result.reference}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">Envoyée le</dt>
            <dd className="font-medium">{at}</dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">Contenu</dt>
            <dd className="font-medium">
              {result.itemCount} point{result.itemCount > 1 ? 's' : ''}, {result.attachmentCount} pièce
              {result.attachmentCount > 1 ? 's' : ''} jointe
              {result.attachmentCount > 1 ? 's' : ''}
            </dd>
          </div>
        </dl>
        {result.alreadyReceived && (
          <p>Cette contribution avait déjà été reçue : elle n’a pas été enregistrée une seconde fois.</p>
        )}
        <p>
          Vos points vont être examinés. Vous suivrez la suite qui leur est donnée dans « Mes contributions »,
          ci-dessous. Conservez la référence si vous souhaitez en parler avec l’équipe projet.
        </p>
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onAnother}>
          Envoyer une autre contribution
        </Button>
        <Button asChild>
          <Link href="/dashboard">Retour au tableau de bord</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
