import { describe, expect, it } from 'vitest';
import {
  FINDING_CATEGORIES,
  REVIEW_BADGES,
  forwardBlockedByReviews,
  openFindingsOf,
  returnBlockedByReviews,
  submitBlockedByReviews,
  type DossierReviews,
  type PieceReview,
} from '../document-review';

const piece = (over: Partial<PieceReview>): PieceReview => ({
  documentId: 'd1',
  name: 'CPS.pdf',
  category: 'Cps',
  currentVersion: 1,
  reviewedHere: true,
  requiredHere: true,
  state: 'pending',
  openFindings: 0,
  ...over,
});

const dossier = (documents: PieceReview[], over: Partial<DossierReviews> = {}): DossierReviews => ({
  stage: 'VALIDATION_SM',
  reviewStage: true,
  reviewerRole: 'SM',
  reviewsRequired: true,
  documents,
  reviews: [],
  missing: [],
  ...over,
});

describe('document reviews (mirror of ReviewGates.cs)', () => {
  it('blocks moving on while a piece is « non conforme », even when reviews are not required', () => {
    const d = dossier([piece({ state: 'rejected' })], { reviewsRequired: false });
    expect(forwardBlockedByReviews(d)).toMatch(/non conforme/);
  });

  it('asks for a decision on every required piece, but not on the reviewer’s own uploads', () => {
    const d = dossier([piece({ documentId: 'a' }), piece({ documentId: 'b', state: 'approved' })]);
    expect(forwardBlockedByReviews(d, 'sm')).toMatch(/la pièce restante/);
    expect(forwardBlockedByReviews(d, 'sm', new Map([['a', 'sm']]))).toBeNull();
    expect(forwardBlockedByReviews(dossier([piece({ requiredHere: false })]))).toBeNull();
  });

  it('lets « conforme avec réserves » move on', () => {
    expect(forwardBlockedByReviews(dossier([piece({ state: 'approved_with_reservations' })]))).toBeNull();
  });

  it('allows a return only with a « non conforme » piece or a missing one', () => {
    expect(returnBlockedByReviews(dossier([piece({ state: 'approved' })]))).toMatch(/déclarez/);
    expect(returnBlockedByReviews(dossier([piece({ state: 'rejected' })]))).toBeNull();
    const missing = dossier([piece({ state: 'approved' })], {
      missing: [{ id: 'f', kind: 'missing', stage: 'VALIDATION_SM', category: 'incomplete', categoryLabel: 'x', text: 'Joindre', at: '' }],
    });
    expect(returnBlockedByReviews(missing)).toBeNull();
    expect(returnBlockedByReviews(dossier([], { reviewsRequired: false }))).toBeNull();
  });

  it('applies nothing outside a review stage', () => {
    const d = dossier([piece({ state: 'rejected' })], { reviewStage: false });
    expect(forwardBlockedByReviews(d)).toBeNull();
    expect(returnBlockedByReviews(d)).toBeNull();
  });

  it('lists only the unanswered points of a document', () => {
    const d = dossier([], {
      reviews: [
        {
          id: 'r',
          documentId: 'd1',
          version: 1,
          stage: 'VALIDATION_SM',
          decision: 'rejected',
          reviewerId: 'sm',
          at: '',
          findings: [
            { id: 'open', kind: 'motif', stage: 'VALIDATION_SM', category: 'clerical', categoryLabel: 'x', text: 'Date', at: '' },
            { id: 'done', kind: 'motif', stage: 'VALIDATION_SM', category: 'clerical', categoryLabel: 'x', text: 'Nom', at: '', response: 'Corrigé' },
          ],
        },
      ],
    });
    expect(openFindingsOf(d, 'd1').map(f => f.id)).toEqual(['open']);
  });

  it('gives every badge a label and an icon, not only a colour', () => {
    for (const badge of Object.values(REVIEW_BADGES)) {
      expect(badge.label).toBeTruthy();
      expect(badge.icon).toBeTruthy();
    }
    expect(new Set(Object.values(REVIEW_BADGES).map(b => b.tone)).size).toBe(Object.keys(REVIEW_BADGES).length);
  });

  it('mirrors the server’s seven reason categories', () => {
    expect(FINDING_CATEGORIES.map(c => c.value)).toEqual([
      'incomplete',
      'regulatory',
      'inconsistency',
      'clerical',
      'form',
      'wrong_piece',
      'other',
    ]);
  });

  it('resubmission waits for an answer to each motif and missing piece, never for a réserve', () => {
    const finding = (id: string, kind: 'motif' | 'reserve', response?: string) => ({
      id, kind, documentId: 'd1', stage: 'VALIDATION_SM', category: 'clerical', categoryLabel: 'x', text: 'Date', at: '', response,
    });
    const review = (findings: ReturnType<typeof finding>[]) => ({
      id: 'r', documentId: 'd1', version: 1, stage: 'VALIDATION_SM', decision: 'rejected' as const, reviewerId: 'sm', at: '', findings,
    });
    const present = [piece({ state: null })];
    expect(submitBlockedByReviews(dossier(present, { reviews: [review([finding('a', 'motif')])] }))).toMatch(/au point signalé/);
    expect(submitBlockedByReviews(dossier(present, { reviews: [review([finding('a', 'motif', 'Corrigé')])] }))).toBeNull();
    expect(submitBlockedByReviews(dossier(present, { reviews: [review([finding('a', 'reserve')])] }))).toBeNull();
    // a motif on a piece withdrawn since then needs no answer
    expect(submitBlockedByReviews(dossier([], { reviews: [review([finding('a', 'motif')])] }))).toBeNull();
  });
});
