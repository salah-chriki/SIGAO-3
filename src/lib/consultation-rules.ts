/**
 * The user consultation's questionnaire, as the API serves it (GET /api/consultation/questionnaire, SIGAO-API
 * Consultation/Questionnaire.cs), and the rules the page applies while the participant answers. The server applies
 * the same rules again (QuestionnaireValidator.cs): this copy only decides what to show and when to stop the
 * participant before sending, never what is accepted.
 */

export type QuestionType = 'single' | 'multi' | 'text' | 'textarea' | 'number';

export interface QuestionOption {
  value: string;
  label: string;
}

export interface QuestionCondition {
  key: string;
  anyOf: string[];
}

export interface Question {
  key: string;
  step: string;
  type: QuestionType;
  label: string;
  hint?: string | null;
  required: boolean;
  options?: QuestionOption[] | null;
  maxLength?: number | null;
  min?: number | null;
  max?: number | null;
  mustExceed?: string | null;
  exclusiveOption?: string | null;
  services?: string[] | null;
  showIf?: QuestionCondition[] | null;
  ruleToConfirm: boolean;
}

export interface QuestionnaireStep {
  key: string;
  title: string;
  intro: string;
  defaultTheme?: string | null;
  requireItemWhen?: QuestionCondition[] | null;
}

export interface ConsultationLimits {
  maxItems: number;
  maxAttachmentsPerItem: number;
  maxAttachmentBytes: number;
  maxRequestAttachmentBytes: number;
  attachmentExtensions: string[];
  titleLength: number;
  situationLength: number;
  expectedLength: number;
  impactDetailLength: number;
  exampleLength: number;
}

export interface Questionnaire {
  version: number;
  open: boolean;
  closesAt?: string | null;
  defaultService: string;
  userName: string;
  directionName?: string | null;
  canReview: boolean;
  steps: QuestionnaireStep[];
  questions: Question[];
  serviceStages: Record<string, string[]>;
  themes: QuestionOption[];
  stages: QuestionOption[];
  impacts: QuestionOption[];
  priorities: QuestionOption[];
  statuses: QuestionOption[];
  services: QuestionOption[];
  limits: ConsultationLimits;
}

/** Answers by question key; one value for single, text and number questions. */
export type Answers = Record<string, string[]>;

/** A point being written (files stay in the browser until the contribution is sent). */
export interface DraftItem {
  /** Local id, for React keys and the dialog. */
  localId: string;
  step: string;
  theme: string;
  title: string;
  currentSituation: string;
  expectedBehaviour: string;
  stage: string;
  impact: string;
  impactDetail: string;
  example: string;
  priority: string;
  files: File[];
}

/** Review status of a point (SIGAO-API Models/Consultation.cs FeedbackStatuses). */
export const STATUS_LABELS: Record<string, string> = {
  NOUVEAU: 'Nouveau',
  EN_ANALYSE: 'En analyse',
  RETENU: 'Retenu comme exigence',
  HORS_PERIMETRE: 'Hors périmètre',
  DOUBLON: 'Doublon',
  TRAITE: 'Traité',
};

export const PRIORITY_LABELS: Record<string, string> = {
  BLOQUANT: 'Bloquant',
  IMPORTANT: 'Important',
  SOUHAITABLE: 'Souhaitable',
};

export const SERVICE_KEY = 'profil.service';

export function serviceOf(answers: Answers): string | undefined {
  return answers[SERVICE_KEY]?.[0];
}

/** Same as QuestionnaireValidator.IsVisible: the service first, then any condition on a question that is itself shown. */
export function isVisible(
  question: Question,
  answers: Answers,
  all: Map<string, Question>,
  service = serviceOf(answers)
): boolean {
  if (!service) return question.key === SERVICE_KEY || (!question.services && !question.showIf);
  if (question.services && !question.services.includes(service)) return false;
  if (!question.showIf) return true;
  return question.showIf.some(condition => {
    const source = all.get(condition.key);
    const values = answers[condition.key];
    return (
      !!source && !!values && isVisible(source, answers, all, service) && values.some(v => condition.anyOf.includes(v))
    );
  });
}

export function questionsByKey(questionnaire: Questionnaire): Map<string, Question> {
  return new Map(questionnaire.questions.map(q => [q.key, q]));
}

export function visibleQuestions(questionnaire: Questionnaire, step: string, answers: Answers): Question[] {
  const all = questionsByKey(questionnaire);
  return questionnaire.questions.filter(q => q.step === step && isVisible(q, answers, all));
}

/** The answers the server will keep: those of the questions shown, empty ones left out. */
export function keptAnswers(questionnaire: Questionnaire, answers: Answers): Answers {
  const all = questionsByKey(questionnaire);
  const kept: Answers = {};
  for (const q of questionnaire.questions) {
    const values = (answers[q.key] ?? []).map(v => v.trim()).filter(Boolean);
    if (values.length > 0 && isVisible(q, answers, all)) kept[q.key] = q.type === 'multi' ? values : [values[0]];
  }
  return kept;
}

/** The DOM id of a question's control, so the error summary can move focus to it. */
export const questionFieldId = (key: string) => `q-${key.replace(/\./g, '-')}`;

/** The errors that stop the participant on a step (keys are field ids, values are messages). */
export function stepErrors(
  questionnaire: Questionnaire,
  step: QuestionnaireStep,
  answers: Answers,
  items: DraftItem[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const q of visibleQuestions(questionnaire, step.key, answers)) {
    const values = (answers[q.key] ?? []).map(v => v.trim()).filter(Boolean);
    const id = questionFieldId(q.key);
    if (values.length === 0) {
      if (q.required)
        errors[id] =
          `${q.label} : ${q.type === 'single' || q.type === 'multi' ? 'choisissez une réponse' : 'répondez à cette question'}.`;
      continue;
    }
    if (q.type === 'number') {
      const n = /^\d+$/.test(values[0]) ? Number(values[0]) : NaN;
      if (Number.isNaN(n) || (q.min != null && n < q.min) || (q.max != null && n > q.max)) {
        errors[id] = `${q.label} : indiquez un nombre entier entre ${q.min} et ${q.max}.`;
        continue;
      }
      const floorValue = q.mustExceed ? answers[q.mustExceed]?.[0] : undefined;
      if (floorValue && /^\d+$/.test(floorValue) && n <= Number(floorValue))
        errors[id] = `${q.label} : le retard doit commencer après le délai normal (${floorValue} jours).`;
    } else if ((q.type === 'text' || q.type === 'textarea') && q.maxLength && values[0].length > q.maxLength) {
      errors[id] = `${q.label} : ${q.maxLength} caractères au maximum.`;
    } else if (q.type === 'multi' && q.exclusiveOption && values.length > 1 && values.includes(q.exclusiveOption)) {
      errors[id] = `${q.label} : « Je ne sais pas » ne peut pas être coché avec d’autres réponses.`;
    }
  }
  const demanded = step.requireItemWhen?.some(c => answers[c.key]?.some(v => c.anyOf.includes(v)));
  if (demanded && !items.some(i => i.step === step.key))
    errors[`points-${step.key}`] = `Vous avez indiqué un manque : décrivez-le dans au moins un point de cette étape.`;
  return errors;
}

export function labelOf(options: QuestionOption[] | null | undefined, value: string | null | undefined): string {
  if (!value) return '—';
  return options?.find(o => o.value === value)?.label ?? value;
}

/** An answer as text: the labels of the choices, or the value itself. */
export function answerText(question: Question, values: string[] | undefined): string {
  if (!values || values.length === 0) return '—';
  if (question.options) return values.map(v => labelOf(question.options, v)).join(', ');
  return question.type === 'number' ? `${values[0]} jours ouvrés` : values[0];
}

export const formatBytes = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`
    : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

/** Why a file cannot be joined to a point, or null (the server checks the content again). */
export function fileRefusal(file: File, limits: ConsultationLimits): string | null {
  const dot = file.name.lastIndexOf('.');
  const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!limits.attachmentExtensions.includes(extension))
    return `« ${file.name} » : seuls les fichiers PNG, JPG et PDF sont acceptés.`;
  if (file.size === 0) return `« ${file.name} » est vide.`;
  if (file.size > limits.maxAttachmentBytes)
    return `« ${file.name} » dépasse ${formatBytes(limits.maxAttachmentBytes)}.`;
  return null;
}
