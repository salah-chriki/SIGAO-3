import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FeedbackItem } from '@/lib/consultation';
import type { Questionnaire } from '@/lib/consultation-rules';

const deleteFeedbackSubmission = vi.hoisted(() => vi.fn());
vi.mock('@/lib/consultation', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/consultation')>()),
  deleteFeedbackSubmission,
}));

import { ReviewPanel } from '../review-panel';

const item = {
  id: 'i1',
  reference: 'CONS-2026-0012-1',
  submissionId: 's1',
  submissionReference: 'CONS-2026-0012',
  submittedAt: '2026-05-04T09:00:00Z',
  authorName: 'Sara Benali',
  service: 'ST',
  function: '',
  mayContact: false,
  theme: 'T',
  title: 'Relance automatique',
  currentSituation: 'a',
  expectedBehaviour: 'b',
  stage: 'E',
  impact: 'I',
  priority: 'P',
  status: 'NOUVEAU',
  rowVersion: '1',
  attachments: [],
} as unknown as FeedbackItem;
const questionnaire = {
  version: 1,
  steps: [],
  questions: [],
  themes: [],
  stages: [],
  impacts: [],
  priorities: [],
  statuses: [{ value: 'NOUVEAU', label: 'Nouveau' }],
  services: [],
} as unknown as Questionnaire;

const onClose = vi.fn();
const onDeleted = vi.fn();
const dialogs = () => document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
const button = (name: string) => screen.getByRole('button', { name });

describe('ReviewPanel: deleting a contribution', () => {
  beforeEach(() => {
    render(
      <ReviewPanel
        item={item}
        questionnaire={questionnaire}
        canDelete
        onClose={onClose}
        onSaved={vi.fn()}
        onDeleted={onDeleted}
      />
    );
  });
  afterEach(() => vi.clearAllMocks());

  it('confirms in the same window; Retour and Escape keep the review being written', async () => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Note interne'), 'À revoir');
    for (const leave of [() => user.click(button('Retour')), () => user.keyboard('{Escape}')]) {
      await user.click(button('Supprimer la contribution'));
      expect(dialogs()).toHaveLength(1);
      expect(screen.getByRole('heading', { name: 'Supprimer la contribution CONS-2026-0012 ?' })).toHaveFocus();
      await leave();
      expect(screen.getByLabelText('Note interne')).toHaveValue('À revoir');
      expect(button('Supprimer la contribution')).toHaveFocus();
    }
    expect(onClose).not.toHaveBeenCalled();
    expect(deleteFeedbackSubmission).not.toHaveBeenCalled();
  });

  it('cannot be closed while deleting, and stays on the summary with the reason when it fails', async () => {
    const user = userEvent.setup();
    let answer = (_: unknown) => {};
    deleteFeedbackSubmission.mockReturnValueOnce(new Promise(r => (answer = r)));
    await user.click(button('Supprimer la contribution'));
    await user.click(button('Confirmer'));
    expect(button('Retour')).toBeDisabled();
    await user.keyboard('{Escape}');
    await user.click(button('Fermer'));
    expect(onClose).not.toHaveBeenCalled();

    answer({ ok: false, status: 500 });
    expect(await screen.findByText('La contribution n’a pas été supprimée')).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();

    // the failure is not shown again on a new try
    await user.click(button('Retour'));
    await user.click(button('Supprimer la contribution'));
    expect(screen.queryByText('La contribution n’a pas été supprimée')).toBeNull();
    deleteFeedbackSubmission.mockResolvedValueOnce({ ok: true });
    await user.click(button('Confirmer'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    expect(deleteFeedbackSubmission).toHaveBeenCalledWith('s1');
  });
});
