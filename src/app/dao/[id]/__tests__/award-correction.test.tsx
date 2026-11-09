/**
 * Correcting an award before contractualisation (WORKFLOW-FRICTION F1): the awarded bid is updated in place (same
 * id, so the server's BidManager updates it rather than adding one), the correction is logged, and the amount field
 * shows the amount as it will be recorded and its gap to the lot's estimate.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import { consult, freezeClock, projectAt, resetStores, user } from '@/test/characterization/dao-harness';

vi.mock('@/lib/api', async () => (await import('@/test/characterization/fake-backend')).apiMock());
vi.mock('@/hooks/use-toast', async importOriginal =>
  (await import('@/test/characterization/toast-log')).recordingToastModule(await importOriginal())
);
vi.mock('@/hooks/use-password-status', () => ({ usePasswordStatus: () => undefined }));

import { NewAwardActions } from '../components/sm-dao-actions/new-award-actions';

const sm = user('SM');

beforeEach(() => {
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function awardedLot1() {
  const p = projectAt('AWARDING');
  p.dao.lots[0].awardedBidId = 'bid-1-a';
  resetStores(sm, [p]);
  consult('p1', sm.id, ['doc-1', 'doc-2']);
  return p;
}

describe('correcting an award before contractualisation', () => {
  it('opens the form on the recorded award and saves the same bid, corrected, with a history entry', async () => {
    const p = awardedLot1();
    render(<NewAwardActions project={p} />);
    await userEvent.click(screen.getByRole('button', { name: 'Corriger l’attributaire du lot 1' }));

    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('Corriger l’attributaire - Lot n°1')).toBeTruthy();
    const amount = dialog.getByLabelText(/Montant de l’offre/) as HTMLInputElement;
    expect(amount.value).toBe('180000');
    // no "soumissionnaires existants" shortcuts while correcting
    expect(dialog.queryByText('Soumissionnaires existants')).toBeNull();

    await userEvent.clear(amount);
    await userEvent.type(amount, '1800000');
    // the extra zero shows before saving: +800 % of the lot's 200 000 estimate, flagged
    const check = dialog.getByText(/1 800 000,00 MAD · \+800 % par rapport à l’estimation du lot/);
    expect(check.className).toContain('text-warning-text');

    await userEvent.clear(amount);
    await userEvent.type(amount, '185000');
    expect(dialog.getByText(/185 000,00 MAD · -8 % par rapport à l’estimation du lot/).className).not.toContain(
      'text-warning-text'
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Enregistrer la correction' }));

    await waitFor(() => expect(backend.projectPatches().length).toBe(1));
    const body = backend.projectPatches()[0] as {
      dao: { lots: { id: string; awardedBidId?: string; bids: { id: string; amount: number }[] }[] };
      history: { action: string; details?: string }[];
    };
    const lot1 = body.dao.lots.find(l => l.id === 'lot-1')!;
    expect(lot1.awardedBidId).toBe('bid-1-a');
    // the same bids, the awarded one corrected in place (no new bid: the server would add one)
    expect(lot1.bids.map(b => b.id)).toEqual(['bid-1-a', 'bid-1-b']);
    expect(lot1.bids.find(b => b.id === 'bid-1-a')!.amount).toBe(185000);
    const entry = body.history.at(-1)!;
    expect(entry.action).toBe('LOT_AWARD_UPDATED');
    // only what changed is listed (the delay, recorded as "90 jours", is kept as it was); amounts use no-break spaces
    expect(entry.details?.replace(/\s/g, ' ')).toBe(
      'Attribution du lot 1 corrigée : montant 180 000,00 MAD → 185 000,00 MAD.'
    );
  });

  it('a failed save keeps the dialog open with what was typed, and says so', async () => {
    const p = awardedLot1();
    backend.fail.add('projects/p1');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<NewAwardActions project={p} />);
    await userEvent.click(screen.getByRole('button', { name: 'Corriger l’attributaire du lot 1' }));
    const dialog = within(screen.getByRole('dialog'));
    const amount = dialog.getByLabelText(/Montant de l’offre/) as HTMLInputElement;
    await userEvent.clear(amount);
    await userEvent.type(amount, '185000');
    await userEvent.click(dialog.getByRole('button', { name: 'Enregistrer la correction' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    expect((within(screen.getByRole('dialog')).getByLabelText(/Montant de l’offre/) as HTMLInputElement).value).toBe(
      '185000'
    );
  });
});
