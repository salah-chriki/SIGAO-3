import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { TaskInbox } from '../task-inbox';
import type { InboxTask } from '@/lib/task-inbox';
import { setUrl } from '@/test/url-search-params';

// the filters, the order and the page live in the URL
vi.mock('next/navigation', async () => ({
  useRouter: (await import('@/test/url-search-params')).useRouter,
  usePathname: (await import('@/test/url-search-params')).usePathname,
  useSearchParams: (await import('@/test/url-search-params')).useSearchParams,
}));
beforeEach(() => setUrl('/dashboard'));

vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

// Radix Select (the supervision filters) needs these in jsdom
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

const task = (i: number, extra: Partial<InboxTask> = {}): InboxTask => ({
  id: `t${i}`,
  projectId: `p${i}`,
  reference: `AO-2026-${String(i).padStart(3, '0')}`,
  title: `Dossier ${i}`,
  stage: 'EXAMEN_SM',
  action: 'Examiner le DAO',
  waitingFor: 'SM',
  kind: 'action',
  waitingDays: i % 10,
  ...extra,
});

// 23 tasks: 2 returned, 3 drafts, some long waits (waitingDays 7–9)
const TASKS: InboxTask[] = [
  task(1, { kind: 'correction', title: 'Réseau informatique', action: 'Corriger le DAO retourné' }),
  task(2, { kind: 'correction' }),
  ...[3, 4, 5].map(i => task(i, { kind: 'draft', action: 'Compléter et soumettre le brouillon' })),
  ...Array.from({ length: 18 }, (_, k) => task(k + 6)),
];

// The row link holds the reference then the title: read the reference part
const refs = () =>
  screen.getAllByRole('rowheader').map(c => within(c).getByRole('link').querySelector('[data-reference]')?.textContent);
const show = () => render(<TaskInbox title="Dossiers en attente de votre action" tasks={TASKS} />);

describe('TaskInbox', () => {
  it('shows 10 rows per page with the shared pager, and announces page changes', async () => {
    show();
    expect(screen.getAllByRole('rowheader')).toHaveLength(10);
    expect(screen.getByText('1–10 sur 23')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(refs()[0]).toBe('AO-2026-011');
    expect(screen.getByText('Page 2 sur 3, lignes 11 à 20 sur 23.')).toBeInTheDocument();
    // focus moves to the rows, not left on the pager button
    expect(screen.getByRole('table').closest('[tabindex="-1"]')).toHaveFocus();
  });

  it('sorts the whole list, not just the page, and goes back to page 1', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Trier par Dossier' }));
    expect(screen.getByText('1–10 sur 23')).toBeInTheDocument();
    expect(refs()[0]).toBe('AO-2026-001');
    await userEvent.click(screen.getByRole('button', { name: 'Trier par Dossier' }));
    expect(refs()[0]).toBe('AO-2026-023');
  });

  it('filters with toggle buttons that show their counts and pressed state', async () => {
    show();
    const group = screen.getByRole('group', { name: 'Filtrer les dossiers' });
    const returned = within(group).getByRole('button', { name: /Retournés/ });
    expect(returned).toHaveTextContent('Retournés2');
    expect(returned).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(returned);
    expect(returned).toHaveAttribute('aria-pressed', 'true');
    expect(refs()).toEqual(['AO-2026-001', 'AO-2026-002']);
    expect(screen.getByText('2 dossiers affichés sur 23')).toBeInTheDocument();
    // no pager for 2 rows
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  });

  it('hides filters that would show nothing', () => {
    render(<TaskInbox title="Inbox" tasks={[task(1), task(2), task(3, { kind: 'correction' })]} />);
    const group = screen.getByRole('group', { name: 'Filtrer les dossiers' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(b => b.textContent)
    ).toEqual(['Tous3', 'Retournés1']);
  });

  it('shows no filter buttons or search for a short list with nothing to filter', () => {
    render(<TaskInbox title="Inbox" tasks={[task(1), task(2)]} />);
    // "Tous" alone would filter nothing, and two rows need no search
    expect(screen.queryByRole('group', { name: 'Filtrer les dossiers' })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('rowheader')).toHaveLength(2);
  });

  it('names every row the same way: reference then title, or the title alone', () => {
    render(<TaskInbox title="Inbox" tasks={[task(1), task(2, { reference: undefined, title: 'Sans référence' })]} />);
    const links = within(screen.getByRole('table')).getAllByRole('link');
    expect(links[0]).toHaveTextContent('AO-2026-001Dossier 1');
    expect(links[0]).toHaveAttribute('href', '/dao/p1?tab=action');
    expect(links[1]).toHaveTextContent(/^Sans référence$/);
  });

  it('searches reference, title and action, ignoring accents and case', async () => {
    show();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher' }), 'reseau');
    expect(refs()).toEqual(['AO-2026-001']);
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Rechercher' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher' }), 'ao-2026-02');
    expect(refs()).toEqual(['AO-2026-020', 'AO-2026-021', 'AO-2026-022', 'AO-2026-023']);
  });

  it('offers to clear the filters when nothing matches', async () => {
    show();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Rechercher' }), 'introuvable');
    // jsdom applies no CSS: the phone card list and the table both render, so the empty state shows twice
    expect(screen.getAllByText('Aucun dossier ne correspond à ces filtres.')).toHaveLength(2);
    await userEvent.click(screen.getAllByRole('button', { name: 'Effacer les filtres' })[0]);
    expect(screen.getAllByRole('rowheader')).toHaveLength(10);
    expect(screen.getByRole('searchbox', { name: 'Rechercher' })).toHaveValue('');
  });

  it('stays on a page that exists when a filter shortens the list', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByText('21–23 sur 23')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Brouillons/ }));
    expect(refs()).toEqual(['AO-2026-003', 'AO-2026-004', 'AO-2026-005']);
  });

  it('supervision: filters by the role waited on and by direction, with only the values the queue holds', async () => {
    const user = userEvent.setup();
    const tasks = [
      task(1, { waitingFor: 'SM', directionId: 'dir-a' }),
      task(2, { waitingFor: 'CE', stage: 'VALIDATION_CE', directionId: 'dir-b' }),
      task(3, { waitingFor: 'SB', stage: 'VALIDATION_ESTIMATION_SB', directionId: 'dir-a' }),
    ];
    render(
      <TaskInbox
        title="Supervision"
        tasks={tasks}
        showWaitingFor
        directionNames={
          new Map([
            ['dir-a', 'DA'],
            ['dir-b', 'DB'],
          ])
        }
      />
    );
    await user.click(screen.getByRole('combobox', { name: 'En attente de' }));
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      'Tout le monde',
      expect.stringMatching(/^SM — /),
      expect.stringMatching(/^CE — /),
      expect.stringMatching(/^SB — /),
    ]);
    await user.click(screen.getByRole('option', { name: /^CE — / }));
    expect(refs()).toEqual(['AO-2026-002']);

    await user.click(screen.getByRole('combobox', { name: 'Direction' }));
    await user.click(await screen.findByRole('option', { name: 'DA' }));
    expect(screen.queryAllByRole('rowheader')).toHaveLength(0);
    await user.click(screen.getAllByRole('button', { name: 'Effacer les filtres' })[0]); // table and cards each have one
    expect(refs()).toHaveLength(3);
  });

  it('shows no role or direction filter outside supervision', () => {
    render(
      <TaskInbox
        title="Mes tâches"
        tasks={[task(1, { directionId: 'dir-a' }), task(2, { waitingFor: 'CE', directionId: 'dir-b' })]}
      />
    );
    expect(screen.queryByRole('combobox', { name: 'En attente de' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Direction' })).not.toBeInTheDocument();
  });

  it('shows no filters or search when there is nothing to do', () => {
    render(<TaskInbox title="Inbox" tasks={[]} />);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByText('Aucun dossier n’attend votre action pour le moment.').length).toBeGreaterThan(0);
  });

  it('also lists the same page as cards for small screens', () => {
    show();
    const cards = screen.getByRole('list', { name: 'Dossiers en attente de votre action' });
    expect(within(cards).getAllByRole('listitem')).toHaveLength(10);
    expect(within(cards).getAllByRole('link')[0]).toHaveTextContent(refs()[0]!);
  });

  it('says how late from the API level, with the working-day unit, and filters on it', async () => {
    const tasks = [
      task(1, { level: 'critical', waitingDays: 15, waitUnit: 'working' }),
      task(2, { level: 'warning', waitingDays: 8, waitUnit: 'working' }),
      task(3, { level: 'normal', waitingDays: 3, waitUnit: 'working' }),
      // no follow-up: a duration in plain days, never a lateness badge
      task(4, { waitingDays: 12, waitUnit: 'calendar' }),
    ];
    render(<TaskInbox title="Dossiers en attente de votre action" tasks={tasks} />);
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Bloqué')).toBeInTheDocument();
    expect(table.getByText('Attente longue')).toBeInTheDocument();
    expect(table.getByText('15 j. ouvrés')).toBeInTheDocument();
    expect(table.getByText('3 j. ouvrés')).toBeInTheDocument();
    expect(table.getByText('12 jours')).toBeInTheDocument();
    expect(table.queryByText('Dans les délais')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Attente longue ou bloqué/ }));
    expect(screen.getAllByRole('rowheader')).toHaveLength(2);
  });
});
