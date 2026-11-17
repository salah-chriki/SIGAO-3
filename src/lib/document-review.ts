/**
 * Per-version reviews of the DAO's pieces (document versions, step 5). The server decides every rule
 * (SIGAO-API/Services/DocumentReviewService.cs, ReviewGates.cs, DossierPolicy.cs); this file holds the labels and the
 * same rules for showing them before a click. Change both together.
 */
import { AlertTriangle, CheckCircle2, Clock, History, XCircle, type LucideIcon } from 'lucide-react';
import type { StatusTone } from '@/components/ui/status-badge';
import type { ProjectStage } from './types';

export type ReviewDecision = 'approved' | 'approved_with_reservations' | 'rejected';
/** The badge of a piece at the current stage: a decision, or « en attente d'examen ». */
export type ReviewState = ReviewDecision | 'pending';
export type FindingKind = 'motif' | 'reserve' | 'missing';

export interface ReviewFinding {
  id: string;
  kind: FindingKind;
  documentId?: string | null;
  version?: number | null;
  missingCategory?: string | null;
  stage: string;
  category: string;
  categoryLabel: string;
  reference?: string | null;
  text: string;
  createdByName?: string | null;
  at: string;
  response?: string | null;
  respondedWithVersion?: number | null;
  respondedAt?: string | null;
}

export interface VersionReview {
  id: string;
  documentId: string;
  version: number;
  stage: string;
  decision: ReviewDecision;
  reviewerId: string;
  reviewerName?: string | null;
  reviewerRole?: string | null;
  note?: string | null;
  at: string;
  findings: ReviewFinding[];
}

export interface PieceReview {
  documentId: string;
  name: string;
  /** backend category (Cps, Rc…) */
  category: string;
  currentVersion: number;
  reviewedHere: boolean;
  requiredHere: boolean;
  state: ReviewState | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  lastDecision?: { stage: string; decision: ReviewDecision; by?: string | null; at: string } | null;
  openFindings: number;
}

export interface DossierReviews {
  stage: ProjectStage;
  reviewStage: boolean;
  reviewerRole: string | null;
  reviewsRequired: boolean;
  documents: PieceReview[];
  reviews: VersionReview[];
  missing: ReviewFinding[];
}

/** Badge of each state: icon, label and tone together, never the colour alone (WCAG 1.4.1). */
export const REVIEW_BADGES: Record<ReviewState | 'superseded', { label: string; tone: StatusTone; icon: LucideIcon }> = {
  pending: { label: 'En attente d’examen', tone: 'pending', icon: Clock },
  approved: { label: 'Conforme', tone: 'success', icon: CheckCircle2 },
  approved_with_reservations: { label: 'Conforme avec réserves', tone: 'warning', icon: AlertTriangle },
  rejected: { label: 'Non conforme', tone: 'danger', icon: XCircle },
  superseded: { label: 'Remplacée', tone: 'neutral', icon: History },
};

export const DECISION_OPTIONS: { value: ReviewDecision; label: string; hint: string }[] = [
  { value: 'approved', label: 'Conforme', hint: 'La pièce peut avancer telle quelle.' },
  {
    value: 'approved_with_reservations',
    label: 'Conforme avec réserves',
    hint: 'La pièce avance ; les points listés seront corrigés dans la prochaine version.',
  },
  { value: 'rejected', label: 'Non conforme', hint: 'La pièce doit être remplacée : le dossier repart pour correction.' },
];

/** Mirror of FindingCategories.Labels (SIGAO-API/Models/DocumentReview.cs). */
export const FINDING_CATEGORIES: { value: string; label: string }[] = [
  { value: 'incomplete', label: 'Pièce incomplète' },
  { value: 'regulatory', label: 'Non-conformité réglementaire' },
  { value: 'inconsistency', label: 'Incohérence entre pièces' },
  { value: 'clerical', label: 'Erreur matérielle' },
  { value: 'form', label: 'Forme : non signée, illisible, mauvais format' },
  { value: 'wrong_piece', label: 'Mauvaise pièce ou mauvaise version' },
  { value: 'other', label: 'Autre' },
];

/** Same minimum as the server (DocumentReviewService.MinTextLength). */
export const MIN_TEXT = 5;

/** What the reviewer must still do before moving the DAO on, or null (ReviewGates: DOCUMENTS_REJECTED / NOT_REVIEWED). */
/** The pieces this user still has to decide on at this stage (their own uploads aside), when decisions are required */
export function undecidedPieces(
  reviews: DossierReviews | null,
  userId?: string,
  uploaders?: Map<string, string>
): PieceReview[] {
  if (!reviews || !reviews.reviewStage || !reviews.reviewsRequired) return [];
  return reviews.documents.filter(
    d => d.requiredHere && d.state === 'pending' && (!userId || uploaders?.get(d.documentId) !== userId)
  );
}

export function forwardBlockedByReviews(reviews: DossierReviews | null, userId?: string, uploaders?: Map<string, string>): string | null {
  if (!reviews || !reviews.reviewStage) return null;
  const rejected = reviews.documents.filter(d => d.reviewedHere && d.state === 'rejected');
  if (rejected.length > 0)
    return `${rejected.length > 1 ? 'Des pièces sont non conformes' : 'Une pièce est non conforme'} : renvoyez le dossier pour correction.`;
  if (!reviews.reviewsRequired) return null;
  const undecided = undecidedPieces(reviews, userId, uploaders);
  if (undecided.length > 0)
    return `Rendez une décision sur ${undecided.length > 1 ? `les ${undecided.length} pièces` : 'la pièce'} restante${undecided.length > 1 ? 's' : ''} (onglet Documents).`;
  return null;
}

/** Why a return for correction is not possible yet, or null (ReviewGates: RETURN_WITHOUT_FINDING). */
export function returnBlockedByReviews(reviews: DossierReviews | null): string | null {
  if (!reviews || !reviews.reviewStage || !reviews.reviewsRequired) return null;
  const rejected = reviews.documents.some(d => d.reviewedHere && d.state === 'rejected');
  const missing = reviews.missing.some(f => f.stage === reviews.stage && !f.response);
  return rejected || missing
    ? null
    : 'Pour renvoyer le dossier, déclarez d’abord une pièce non conforme ou manquante dans l’onglet Documents.';
}

/** The open points on a document (motifs and réserves not yet answered), oldest first. */
export function openFindingsOf(reviews: DossierReviews | null, documentId: string): ReviewFinding[] {
  if (!reviews) return [];
  return reviews.reviews
    .filter(r => r.documentId === documentId)
    .flatMap(r => r.findings)
    .filter(f => !f.response);
}

/** Every decision on a document, latest first. */
export function decisionsOf(reviews: DossierReviews | null, documentId: string): VersionReview[] {
  if (!reviews) return [];
  return reviews.reviews.filter(r => r.documentId === documentId).slice().reverse();
}

/**
 * Why the editor can't resubmit yet, or null (ReviewGates: FINDINGS_UNANSWERED): every motif on a piece still in the
 * dossier and every missing piece needs an answer. Réserves never block.
 */
export function submitBlockedByReviews(reviews: DossierReviews | null, where = ' (onglet Documents)'): string | null {
  if (!reviews) return null;
  const present = new Set(reviews.documents.map(d => d.documentId));
  const open =
    reviews.reviews.flatMap(r => r.findings).filter(f => f.kind === 'motif' && !f.response && !!f.documentId && present.has(f.documentId))
      .length + reviews.missing.filter(f => !f.response).length;
  if (open === 0) return null;
  return `Répondez d’abord ${open > 1 ? `aux ${open} points signalés` : 'au point signalé'} par les validateurs${where}.`;
}
