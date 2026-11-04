/**
 * Characterization of StDaoView (cleanup hotspot #2): the 1,059-line component that holds the ST draft form,
 * the ST workflow steps (submit, contract signature, execution, reception, payment corrections) and their
 * rendering. Pins the outline per stage, every button's effect through the crawler, and the draft form's
 * save/submit payloads with their guards. Shared children are stubbed; the lot editor (dao/new components)
 * stays real because editing lots is part of this view's behavior.
 *
 * Snapshots are the current behavior; never update them to make a refactoring pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Project, ProjectStage } from '@/lib/types';
import { backend, installFetchStub } from '@/test/characterization/fake-backend';
import {
  ALL_STAGES,
  consult,
  dialog,
  freezeClock,
  outline,
  patchDiff,
  projectAt,
  resetStores,
  user,
} from '@/test/characterization/dao-harness';
import { crawl, mountWith } from '@/test/characterization/crawl';
import { toastLog } from '@/test/characterization/toast-log';

vi.mock('@/lib/api', async () => (await import('@/test/characterization/fake-backend')).apiMock());
vi.mock('@/hooks/use-toast', async importOriginal =>
  (await import('@/test/characterization/toast-log')).recordingToastModule(await importOriginal())
);
vi.mock('@/hooks/use-password-status', () => ({ usePasswordStatus: () => undefined }));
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

vi.setConfig({ testTimeout: 120_000 });

const st = user('ST', { id: 'st1' });

function prepare(project: Project, perViewData = false) {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: perViewData } as never;
  resetStores(st, [project]);
}

function view(project: Project) {
  return mountWith(<StDaoView project={project} user={st} />);
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  });
}

const sent = (before: Project) =>
  backend
    .writes()
    .map(w =>
      w.method === 'PATCH' && /^projects\/[^/]+$/.test(w.path)
        ? { PATCH: w.path, ...patchDiff(before, w.body as Record<string, unknown>) }
        : { [w.method]: w.path, body: w.body }
    );

beforeEach(() => {
  freezeClock();
  installFetchStub();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('StDaoView: outline per stage', () => {
  it.each(ALL_STAGES)('at %s', stage => {
    const p = projectAt(stage as ProjectStage);
    prepare(p);
    view(p);
    expect(outline()).toMatchSnapshot();
  });

  it('with SM revisions on the draft', () => {
    const p = projectAt('ELABORATION');
    p.dao.revisions = [
      { userId: 'sm1', from: 'SM', comment: 'Compléter le CPS', date: '2026-02-05T10:00:00Z' as never, treated: false },
    ];
    prepare(p);
    view(p);
    expect(outline()).toMatchSnapshot();
  });

  it('PER_VIEW_DATA off reads the project from the store list, on uses the prop', () => {
    const prop = projectAt('ELABORATION', { name: 'Version passée en prop' });
    const listed = projectAt('ELABORATION', { name: 'Version de la liste' });
    for (const flag of [false, true]) {
      window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: flag } as never;
      resetStores(st, [listed]);
      view(prop);
      expect([flag, (screen.getAllByRole('textbox')[0] as HTMLInputElement).value]).toMatchSnapshot();
      cleanup();
    }
  });
});

describe('StDaoView: every button (crawler)', () => {
  const scenarios: [string, () => Project][] = [
    ['ELABORATION draft', () => projectAt('ELABORATION')],
    [
      'a market waiting for the ST signature',
      () => {
        const p = projectAt('CONTRACTING');
        p.markets![0].contract!.signedByHolder = true;
        return p;
      },
    ],
    ['EXECUTION running', () => projectAt('EXECUTION')],
    [
      'EXECUTION waiting for reception',
      () => projectAt('EXECUTION', { execution: { status: 'En attente de réception' } } as Partial<Project>),
    ],
    [
      'RECEPTION with reserves',
      () =>
        projectAt('RECEPTION', {
          execution: {
            status: 'Réception avec réserves',
            receptionCommission: { members: ['A B'], date: '2026-04-10' as never },
          },
        } as Partial<Project>),
    ],
    [
      'LIQUIDATION invoice to certify',
      () => projectAt('LIQUIDATION', { execution: { status: 'Terminé', invoice: { url: '#' } } } as Partial<Project>),
    ],
    [
      'payment rejected by SOR',
      () =>
        projectAt('LIQUIDATION', {
          payment: { status: 'Rejeté par SOR', sorRemarks: 'Facture manquante' },
        } as Partial<Project>),
    ],
  ];
  it.each(scenarios)('%s', async (_t, make) => {
    const p = make();
    const mount = () => {
      prepare(p);
      consult('p1', st.id, ['doc-1', 'doc-2']);
      return view(p);
    };
    expect({
      asRendered: await crawl(mount, { before: p }),
      withFieldsFilled: await crawl(mount, { prefill: true, before: p }),
    }).toMatchSnapshot();
  });
});

describe('StDaoView: the draft form', () => {
  it('Save is disabled until something changes, then saves the form into dao', async () => {
    const p = projectAt('ELABORATION');
    prepare(p);
    view(p);
    const saveButtons = () =>
      screen
        .getAllByRole('button')
        .filter(b => /Enregistrer/.test(b.textContent || ''))
        .map(b => `${b.textContent?.trim()} disabled=${(b as HTMLButtonElement).disabled}`);
    const before = saveButtons();
    const [titleBox] = screen.getAllByRole('textbox') as HTMLInputElement[];
    await userEvent.clear(titleBox);
    await userEvent.type(titleBox, 'Nouveau titre');
    const after = saveButtons();
    const save = screen
      .getAllByRole('button')
      .find(b => /Enregistrer/.test(b.textContent || '') && !(b as HTMLButtonElement).disabled)!;
    await userEvent.click(save);
    await settle();
    expect({ before, after, sent: sent(p), toasts: [...toastLog], afterSave: saveButtons() }).toMatchSnapshot();
  });

  it.each([
    ['is blocked while a required document is missing', false],
    ['with every required document: the payload, the notification, and the revision marked treated', true],
  ])('submit for validation %s', async (_t, allDocs) => {
    const p = projectAt('ELABORATION');
    if (allDocs)
      p.dao.documents.push({
        id: 'doc-3',
        name: 'Avis.pdf',
        url: '#',
        category: 'Avis de l’appel d’offre',
        uploadedBy: 'st1',
      });
    p.dao.revisions = [
      { userId: 'sm1', from: 'SM', comment: 'old', date: '2026-02-04T10:00:00Z' as never, treated: false },
      { userId: 'sm1', from: 'SM', comment: 'new', date: '2026-02-05T10:00:00Z' as never, treated: false },
    ];
    prepare(p);
    view(p);
    const submit = screen.getAllByRole('button').find(b => /Soumettre/.test(b.textContent || ''))!;
    await userEvent.click(submit);
    const confirm = dialog()
      .getAllByRole('button')
      .filter(b => !/Annuler|Close|Fermer/.test(b.textContent || '') && !(b as HTMLButtonElement).disabled)
      .pop()!;
    await userEvent.click(confirm);
    await settle();
    expect({ sent: sent(p), toasts: [...toastLog] }).toMatchSnapshot();
  });

  it.each([
    [
      'without a launch date',
      (p: Project) => {
        p.dao.expectedLaunchDate = undefined;
      },
    ],
    [
      'with a lot missing its title',
      (p: Project) => {
        p.dao.lots[1].title = '';
      },
    ],
    [
      'with a lot budget of 0',
      (p: Project) => {
        p.dao.lots[0].estimatedBudget = 0;
      },
    ],
  ])('submit is refused %s', async (_t, tweak) => {
    const p = projectAt('ELABORATION');
    tweak(p);
    prepare(p);
    view(p);
    const submit = screen.getAllByRole('button').find(b => /Soumettre/.test(b.textContent || ''))!;
    const disabled = (submit as HTMLButtonElement).disabled;
    if (!disabled) {
      await userEvent.click(submit);
      const confirm = dialog()
        .getAllByRole('button')
        .filter(b => !/Annuler|Close|Fermer/.test(b.textContent || '') && !(b as HTMLButtonElement).disabled)
        .pop();
      if (confirm) await userEvent.click(confirm);
      await settle();
    }
    expect({ submitDisabled: disabled, sent: sent(p), toasts: [...toastLog] }).toMatchSnapshot();
  });

  it('choosing another project master copies its priority, nature, mode and launch date', async () => {
    const p = projectAt('ELABORATION');
    prepare(p);
    const { useProjectMasterStore } = await import('@/stores/project-master-store');
    useProjectMasterStore.setState({
      projectMasters: [
        { id: 'pm1', title: 'Programme froid 2026' },
        {
          id: 'pm2',
          title: 'Programme eau 2026',
          priority: 'Élevée',
          nature: 'Fournitures',
          passationMode: 'Consultation',
          expectedLaunchDate: '2026-09-01',
        },
      ],
    } as never);
    view(p);
    const before = outline();
    const combos = screen.queryAllByRole('combobox');
    const pmCombo = combos.find(c => /Programme/.test(c.textContent || ''));
    if (pmCombo) {
      await userEvent.click(pmCombo);
      const option = await screen.findByRole('option', { name: /Programme eau 2026/ });
      await userEvent.click(option);
    }
    await waitFor(() => expect(true).toBe(true));
    expect({ found: !!pmCombo, changed: before === outline() ? 'no change' : outline() }).toMatchSnapshot();
  });
});
