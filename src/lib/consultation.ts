import { fetchFromApi, mutateApi } from '@/lib/api';
import { apiErrorMessage } from '@/lib/api-error';
import type { PagedResult } from '@/lib/data';
import { questionFieldId, type Answers, type DraftItem, type Questionnaire } from '@/lib/consultation-rules';

/**
 * Calls of the user consultation (SIGAO-API Controllers/ConsultationController.cs). Reads go through the server
 * (fetchFromApi), the review through mutateApi; the contribution itself is a multipart form the browser sends to
 * /api (the session cookie authenticates it in middleware.ts), because it carries files.
 */

export interface ConsultationSubmitted {
  id: string;
  reference: string;
  submittedAt: string;
  itemCount: number;
  attachmentCount: number;
  alreadyReceived: boolean;
}

export interface FeedbackAttachment {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

export interface MyItem {
  id: string;
  reference: string;
  title: string;
  theme: string;
  status: string;
  publicNote?: string | null;
  attachments: FeedbackAttachment[];
}

export interface MySubmission {
  id: string;
  reference: string;
  submittedAt: string;
  items: MyItem[];
}

export interface FeedbackItem {
  id: string;
  reference: string;
  submissionId: string;
  submissionReference: string;
  submittedAt: string;
  authorName: string;
  authorEmail?: string | null;
  service: string;
  serviceOther?: string | null;
  function: string;
  directionName?: string | null;
  mayContact: boolean;
  step: string;
  theme: string;
  title: string;
  currentSituation: string;
  expectedBehaviour: string;
  stage: string;
  impact: string;
  impactDetail?: string | null;
  example?: string | null;
  priority: string;
  status: string;
  reviewPriority?: string | null;
  reviewTheme?: string | null;
  reviewStage?: string | null;
  duplicateOfId?: string | null;
  duplicateOfReference?: string | null;
  reviewNote?: string | null;
  publicNote?: string | null;
  requirementRef?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  rowVersion: string;
  attachments: FeedbackAttachment[];
}

export interface FeedbackSubmission {
  id: string;
  reference: string;
  submittedAt: string;
  authorName: string;
  authorEmail?: string | null;
  authorRole?: string | null;
  directionName?: string | null;
  service: string;
  serviceOther?: string | null;
  function: string;
  mayContact: boolean;
  finalComment?: string | null;
  questionnaireVersion: number;
  answers: Answers;
  items: FeedbackItem[];
}

export interface FeedbackSummary {
  submissions: number;
  participants: number;
  items: number;
  blocking: number;
  byStatus: Record<string, number>;
  byService: Record<string, number>;
}

export interface FeedbackItemQuery {
  service?: string;
  theme?: string;
  stage?: string;
  priority?: string;
  reviewPriority?: string;
  status?: string;
  from?: string;
  to?: string;
  search?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface FeedbackReview {
  status: string;
  reviewPriority?: string | null;
  reviewTheme?: string | null;
  reviewStage?: string | null;
  duplicateOfId?: string | null;
  reviewNote?: string | null;
  publicNote?: string | null;
  requirementRef?: string | null;
  rowVersion: string;
}

export interface RuleQuestionResult {
  key: string;
  label: string;
  type: string;
  respondents: number;
  counts: Record<string, Record<string, number>>;
  numbers: Record<string, number[]>;
  texts: { service: string; submissionReference: string; label: string; value: string }[];
}

export interface FeedbackExport {
  items: FeedbackItem[];
  submissions: FeedbackSubmission[];
  truncated: boolean;
}

// 'all' is the filter dropdowns' "no filter": not sent
function queryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') params.set(key, String(value));
  }
  return params.toString();
}

export const getQuestionnaire = () => fetchFromApi<Questionnaire>('consultation/questionnaire', { cache: 'no-store' });
export const getMySubmissions = () =>
  fetchFromApi<MySubmission[]>('consultation/submissions/mine', { cache: 'no-store' });
export const getFeedbackItems = (query: FeedbackItemQuery) =>
  fetchFromApi<PagedResult<FeedbackItem>>(`consultation/items?${queryString(query)}`, { cache: 'no-store' });
export const getFeedbackSummary = () =>
  fetchFromApi<FeedbackSummary>('consultation/items/summary', { cache: 'no-store' });
export const getFeedbackSubmission = (id: string) =>
  fetchFromApi<FeedbackSubmission>(`consultation/submissions/${encodeURIComponent(id)}`, { cache: 'no-store' });
export const getFeedbackExport = (query: FeedbackItemQuery) =>
  fetchFromApi<FeedbackExport>(
    `consultation/export?${queryString({ ...query, page: undefined, pageSize: undefined })}`,
    { cache: 'no-store' }
  );
export const getFeedbackRules = () => fetchFromApi<RuleQuestionResult[]>('consultation/rules', { cache: 'no-store' });

export const reviewFeedbackItem = (id: string, review: FeedbackReview) =>
  mutateApi<FeedbackItem>(`consultation/items/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(review),
  });

export const deleteFeedbackSubmission = (id: string) =>
  mutateApi<unknown>(`consultation/submissions/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** The download link of an attachment (same origin: the session cookie authenticates it). */
export const attachmentUrl = (id: string) => `/api/consultation/attachments/${encodeURIComponent(id)}`;

/** Where a field error of the API lands on the page: a question, a point, or a step's points. */
export function fieldIdOfServerError(key: string): string {
  if (key.startsWith('answers.')) return questionFieldId(key.slice('answers.'.length));
  const item = /^items\[(\d+)\]/.exec(key);
  if (item) return `point-${item[1]}`;
  if (key.startsWith('steps.')) return `points-${key.slice('steps.'.length)}`;
  return 'consultation-submit';
}

export type SubmitOutcome =
  | { ok: true; data: ConsultationSubmitted }
  | { ok: false; status: number; message: string; fieldErrors: Record<string, string> };

/**
 * Sends the contribution: the answers and points as JSON ("payload"), each point's files as "item-{index}". The
 * same submissionKey sent again (a retry after a lost answer) gets the first contribution back, never a second one.
 */
export async function submitContribution(
  submissionKey: string,
  answers: Answers,
  items: DraftItem[]
): Promise<SubmitOutcome> {
  const form = new FormData();
  form.append(
    'payload',
    JSON.stringify({
      submissionKey,
      answers,
      items: items.map(({ localId: _localId, files: _files, impactDetail, example, ...item }) => ({
        ...item,
        impactDetail: impactDetail || null,
        example: example || null,
      })),
    })
  );
  items.forEach((item, index) => item.files.forEach(file => form.append(`item-${index}`, file, file.name)));

  let response: Response;
  try {
    response = await fetch('/api/consultation/submissions', { method: 'POST', body: form, credentials: 'same-origin' });
  } catch {
    return { ok: false, status: 0, message: apiErrorMessage(0), fieldErrors: {} };
  }
  const text = await response.text().catch(() => '');
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (response.ok) return { ok: true, data: body as ConsultationSubmitted };

  const refusal = (body ?? {}) as { error?: { message?: string }; errors?: Record<string, string[]> };
  const fieldErrors: Record<string, string> = {};
  for (const [key, messages] of Object.entries(refusal.errors ?? {})) {
    const id = fieldIdOfServerError(key);
    if (!fieldErrors[id] && messages?.[0]) fieldErrors[id] = messages[0];
  }
  return {
    ok: false,
    status: response.status,
    message: apiErrorMessage(response.status, refusal.error?.message ?? ''),
    fieldErrors,
  };
}
