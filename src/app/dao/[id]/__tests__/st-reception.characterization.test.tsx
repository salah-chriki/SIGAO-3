/**
 * Characterization of StDaoView’s execution-to-closure chain (cleanup hotspot #2), written from the surviving
 * mutants of the first mutation run: request reception, designate the reception commission (members form),
 * validate or reject the reception, certify the invoice, pronounce the definitive reception. Each case drives the
 * real dialogs and records what is sent (PATCH diff, notification) and the toasts.
 *
 * Snapshots are the current behavior; never update them to make a refactoring pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Project, ProjectStage } from '@/lib/types';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import { freezeClock, outline, patchDiff, projectAt, resetStores, user } from '@/test/characterization/dao-harness';
import { toastLog } from '@/test/characterization/toast-log';

vi.mock('@/lib/api', async () => (await import('@/test/characterization/fake-backend')).apiMock());
vi.mock('@/hooks/use-toast', async importOriginal =>
  (await import('@/test/characterization/toast-log')).recordingToastModule(await importOriginal())
);
vi.mock('@/hooks/use-password-status', () => ({ usePasswordStatus: () => undefined }));
// The reference check is debounced (audit R17); here it answers at once, or a confirm button would still be disabled when the test clicks it
vi.mock('@/hooks/use-reference-check', async importOriginal => ({
  ...(await importOriginal<typeof import('@/hooks/use-reference-check')>()),
  useReferenceCheck: () => ({ status: 'available' }),
}));
vi.mock('@/app/dao/[id]/components/dao-details', async () =>
  (await import('@/test/characterization/stubs')).stubModule('DaoDetails')
);
vi.mock('@/app/dao/[id]/components/provisional-timeline', async () =>
  (await import('@/test/characterization/stubs')).stubModule('ProvisionalTimeline')
);
vi.mock('@/components/shared/history-log', async () =>
  (await import('@/test/characterization/stubs')).stubModule('HistoryLog')
);
vi.mock('@/components/shared/editable-dao-documents', async () =>
  (await import('@/test/characterization/stubs')).stubModule('EditableDaoDocuments')
);
vi.mock('@/components/shared/document-checklist', async () =>
  (await import('@/test/characterization/stubs')).stubModule('DocumentChecklist')
);

import StDaoView from '../components/st-dao-view';

vi.setConfig({ testTimeout: 60_000 });

const st = user('ST', { id: 'st1' });

/** The innermost open dialog: dialogs nest (an alert dialog opens over the form dialog) */
const top = () =>
  within(Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).pop() as HTMLElement);

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
}

function show(project: Project) {
  resetStores(st, [project]);
  render(<StDaoView project={project} user={st} />);
}

const sent = (before: Project) =>
  backend
    .writes()
    .map(w =>
      w.method === 'PATCH' && /^projects\/[^/]+$/.test(w.path)
        ? { PATCH: w.path, ...patchDiff(before, w.body as Record<string, unknown>) }
        : { [w.method]: w.path, body: w.body }
    );

/** the per-member remove buttons are icon-only: the dialog’s buttons without a text label, minus the close X */
const removeButtons = () =>
  top()
    .getAllByRole('button')
    .filter(
      b => !(b.textContent || '').trim() && b.getAttribute('aria-label') !== 'Close' && !b.querySelector('.sr-only')
    ) as HTMLButtonElement[];

const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const clickTop = (name: string | RegExp) => userEvent.click(top().getByRole('button', { name }));
const result = (before: Project) => ({ sent: sent(before), toasts: [...toastLog] });

const atReception = (execution: Project['execution']) => projectAt('RECEPTION', { execution } as Partial<Project>);

beforeEach(() => {
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('execution → reception', () => {
  it('request reception', async () => {
    const p = projectAt('EXECUTION');
    show(p);
    await click(/Demander la réception/);
    if (document.querySelector('[role="alertdialog"], [role="dialog"]')) await clickTop(/Confirmer|Demander/);
    await settle();
    expect(result(p)).toMatchSnapshot();
  });

  it('request a suspension', async () => {
    const p = projectAt('EXECUTION');
    show(p);
    await click(/Suspendre|suspension/i);
    if (document.querySelector('[role="alertdialog"], [role="dialog"]')) await clickTop(/Confirmer|Demander/);
    await settle();
    expect(result(p)).toMatchSnapshot();
  });

  it('request termination needs a reason', async () => {
    const p = projectAt('EXECUTION');
    show(p);
    await click('Demander la résiliation');
    // Without a reason, the request is refused on the field and nothing is sent
    await clickTop('Demander la résiliation');
    expect(top().getByText('Un commentaire est obligatoire pour cette décision.')).toBeTruthy();
    expect(backend.writes()).toEqual([]);
    await userEvent.type(top().getByRole('textbox'), 'Manquements répétés');
    await clickTop('Demander la résiliation');
    await settle();
    expect(result(p)).toMatchSnapshot();
  });
});

describe('the reception commission', () => {
  const noCommission = () => atReception({ status: 'En attente de réception' });

  it('the designate button opens a form with one empty member; Enregistrer is disabled until a member is complete', async () => {
    const p = noCommission();
    show(p);
    await click('Désigner la commission de réception');
    const state = () => ({
      fields: top()
        .getAllByRole('textbox')
        .map(e => `${(e as HTMLInputElement).id}=${(e as HTMLInputElement).value}`),
      save: (top().getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement).disabled,
      removeEnabled: removeButtons().filter(b => !b.disabled).length,
    });
    const steps: Record<string, unknown> = { initial: state() };
    await userEvent.type(top().getByLabelText('Prénom'), 'Karim');
    steps['first name only'] = state();
    await userEvent.type(top().getByLabelText('Nom'), 'Alaoui');
    steps['complete member'] = state();
    await clickTop(/Ajouter un membre/);
    steps['second (empty) member added'] = state();
    await clickTop(/Ajouter un membre/);
    steps['third member added'] = state();
    expect(steps).toMatchSnapshot();
  });

  it('designate: complete members are kept, incomplete ones dropped', async () => {
    const p = noCommission();
    show(p);
    await click('Désigner la commission de réception');
    await userEvent.type(top().getByLabelText('Prénom'), 'Karim');
    await userEvent.type(top().getByLabelText('Nom'), 'Alaoui');
    await clickTop(/Ajouter un membre/);
    const firstNames = top().getAllByLabelText('Prénom');
    const lastNames = top().getAllByLabelText('Nom');
    await userEvent.type(firstNames[1], 'Sara');
    await userEvent.type(lastNames[1], 'Benali');
    await clickTop(/Ajouter un membre/);
    await userEvent.type(top().getAllByLabelText('Prénom')[2], 'Sans nom');
    await clickTop('Enregistrer');
    await clickTop('Confirmer');
    await settle();
    expect(result(p)).toMatchSnapshot();
  });

  it('the summary is a step of the same window: Retour and Escape keep what was typed', async () => {
    show(noCommission());
    await click('Désigner la commission de réception');
    await userEvent.type(top().getByLabelText('Prénom'), 'Karim');
    await userEvent.type(top().getByLabelText('Nom'), 'Alaoui');
    await clickTop(/Ajouter un membre/);
    await userEvent.type(top().getAllByLabelText('Prénom')[1], 'Sans nom');
    for (const leave of [() => clickTop('Retour'), () => userEvent.keyboard('{Escape}')]) {
      await clickTop('Enregistrer');
      expect(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).toHaveLength(1);
      expect(top().getByRole('heading', { name: 'Désigner cette commission ?' })).toHaveFocus();
      expect(top().getByText('Karim Alaoui')).toBeTruthy();
      expect(top().getByText('1 ligne incomplète ne sera pas enregistrée.')).toBeTruthy();
      await leave();
      expect(top().getAllByLabelText<HTMLInputElement>('Prénom')[0].value).toBe('Karim');
      expect(top().getByRole('button', { name: 'Enregistrer' })).toHaveFocus();
    }
    expect(backend.writes()).toEqual([]);
  });

  it('removing a member keeps the others, and the last one cannot be removed', async () => {
    const p = noCommission();
    show(p);
    await click('Désigner la commission de réception');
    await userEvent.type(top().getByLabelText('Prénom'), 'Un');
    await clickTop(/Ajouter un membre/);
    await userEvent.type(top().getAllByLabelText('Prénom')[1], 'Deux');
    await clickTop(/Ajouter un membre/);
    await userEvent.type(top().getAllByLabelText('Prénom')[2], 'Trois');
    const trash = removeButtons;
    fireEvent.click(trash()[1]); // userEvent refuses: Radix leaves pointer-events: none on the icon button’s ancestors
    const afterMiddle = top()
      .getAllByLabelText('Prénom')
      .map(e => (e as HTMLInputElement).value);
    fireEvent.click(trash()[0]);
    const afterFirst = top()
      .getAllByLabelText('Prénom')
      .map(e => (e as HTMLInputElement).value);
    expect({ afterMiddle, afterFirst, lastRemovable: !trash()[0].disabled }).toMatchSnapshot();
  });
});

describe('validate or reject the reception', () => {
  const withCommission = () =>
    atReception({
      status: 'En attente de réception',
      receptionCommission: { members: ['Karim Alaoui'], date: '2026-04-10' as never },
    });

  it('shown when a commission exists and there is no report yet', () => {
    show(withCommission());
    expect(outline()).toMatchSnapshot();
  });

  it('validate: the project moves to LIQUIDATION and an invoice placeholder is stored', async () => {
    const p = withCommission();
    show(p);
    await click('Valider ou rejeter la réception');
    await clickTop('Enregistrer');
    expect(top().getByText(/Le projet passera à l’étape de Liquidation/)).toBeTruthy();
    await clickTop('Confirmer');
    await settle();
    expect(result(p)).toMatchSnapshot();
  });

  it('reject: remarks are required, then reserves are recorded and the stage stays', async () => {
    const p = withCommission();
    show(p);
    await click('Valider ou rejeter la réception');
    await userEvent.click(top().getByLabelText(/Non validé/));
    const save = () => top().getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement;
    const before = save().disabled;
    await userEvent.type(top().getByRole('textbox'), 'Peinture à reprendre');
    const after = save().disabled;
    await userEvent.click(save());
    expect(top().getByText(/Des réserves seront notifiées au prestataire/)).toBeTruthy();
    await clickTop('Confirmer');
    await settle();
    expect({ saveDisabledWithoutRemarks: before, saveDisabledWithRemarks: after, ...result(p) }).toMatchSnapshot();
  });
});

describe('invoice and closure', () => {
  it('certify the invoice: certified flag, notification to SM', async () => {
    const p = projectAt('LIQUIDATION', { execution: { status: 'Terminé', invoice: { url: '#' } } } as Partial<Project>);
    show(p);
    await click('Certifier la facture');
    await clickTop('Certifier la facture');
    await settle();
    expect(result(p)).toMatchSnapshot();
  });

  it.each([
    ['not shown before payment', undefined],
    ['shown once the payment is made', { status: 'Payé' }],
  ])('definitive reception %s', async (_t, payment) => {
    const p = projectAt('LIQUIDATION', { payment, execution: { status: 'Terminé' } } as Partial<Project>);
    show(p);
    const button = screen.queryByRole('button', { name: 'Prononcer la réception définitive' });
    if (button) {
      await userEvent.click(button);
      await clickTop('Prononcer la réception définitive');
      await settle();
    }
    expect({ shown: !!button, ...result(p) }).toMatchSnapshot();
  });

  it.each(['LIQUIDATION', 'CLOSED'] as ProjectStage[])('payment corrections after a rejection at %s', async stage => {
    const p = projectAt(stage, {
      payment: { status: 'Rejeté par TP', tpRemarks: 'Montant erroné' },
    } as Partial<Project>);
    show(p);
    const button = screen.queryByRole('button', { name: /Corrections|Resoumettre|corrections/ });
    if (button) {
      await userEvent.click(button);
      const confirm = Array.from(document.querySelectorAll('[role="alertdialog"], [role="dialog"]')).length
        ? top()
            .queryAllByRole('button')
            .filter(b => !/Annuler|Close|Fermer/.test(b.textContent || ''))
            .pop()
        : undefined;
      if (confirm) await userEvent.click(confirm);
      await settle();
    }
    expect({ shown: !!button, ...result(p) }).toMatchSnapshot();
  });
});
