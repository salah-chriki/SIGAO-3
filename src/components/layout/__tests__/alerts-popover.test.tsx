/**
 * The alert centre on the web side (lib/alerts.ts, stores/alert-store.ts): the header button's badge, its panel and
 * the dashboard digest. Which alerts exist is the API's business (SIGAO-API tests/.../AlertTests.cs); this checks
 * what each role is shown of them.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Alert } from '@/lib/alerts';

const backend = vi.hoisted(() => ({
  alerts: [] as unknown[],
  calls: 0,
  paths: [] as string[],
  fail: false,
  gate: null as Promise<void> | null,
}));

vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    const [p, qs] = path.split('?');
    if (p !== 'alerts') throw new Error(`Resource not found: ${path} (404)`);
    backend.calls++;
    backend.paths.push(path);
    // what the server holds when the request is read, not when it answers
    const answer = structuredClone(backend.alerts) as { severity: string }[];
    if (backend.gate) await backend.gate;
    if (backend.fail) throw new Error('A network error occurred.');
    // like the API (AlertsController): ?top=N keeps the N most urgent visible ones, with the counts of all of them
    const top = Number(new URLSearchParams(qs).get('top') ?? 0);
    const visible = answer.filter(x => x.severity !== 'info');
    return {
      generatedAt: '2026-11-12T08:00:00Z',
      alerts: top > 0 ? visible.slice(0, top) : answer,
      total: visible.length,
      criticalCount: visible.filter(x => x.severity === 'critical').length,
    };
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/dashboard',
}));

import { AlertsPopover } from '../alerts-popover';
import { AlertsDigest } from '@/components/shared/alerts-digest';
import { useAuthStore } from '@/stores/auth-store';
import { invalidateAlerts, useAlertStore } from '@/stores/alert-store';
import { visibleAlerts, hasAlertCentre, waitingText } from '@/lib/alerts';

const alert = (id: string, extra: Partial<Alert>): Alert => ({
  id,
  type: 'ACTION_PENDING',
  category: 'action',
  severity: 'info',
  projectId: `p-${id}`,
  reference: `AO-${id}`,
  title: `Dossier ${id}`,
  stage: 'EXAMEN_SM',
  directionId: 'dir-1',
  message: `Message ${id}`,
  actorRoles: ['SM'],
  forMe: true,
  href: `/dao/p-${id}`,
  actionLabel: 'Traiter le dossier',
  ...extra,
});

const ALERTS: Alert[] = [
  alert('late', {
    type: 'LAUNCH_LATE',
    category: 'overdue',
    severity: 'critical',
    message: 'Lancement prévu dépassé de 9 jours',
    days: 9,
    dueDate: '2026-11-03T00:00:00',
  }),
  alert('soon', {
    type: 'MILESTONE_SOON',
    category: 'deadline',
    severity: 'warning',
    message: 'Approbation : échéance dans 3 jours',
    days: 3,
  }),
  alert('turn', { severity: 'info', message: 'Examiner le DAO', days: 1 }),
  alert('watch', {
    type: 'NO_ACTOR',
    category: 'workflow',
    severity: 'critical',
    forMe: false,
    actorRoles: ['Admin', 'FunctionalAdmin'],
  }),
];

/** What the API sends an SM (AlertRules.ForViewer): its own alerts, not the access managers' */
const FOR_SM = ALERTS.filter(a => a.id !== 'watch');

function signIn(role: string) {
  useAuthStore.setState({ user: { id: `u-${role}`, fullName: `${role} User`, email: 'x@x', role } as never });
}

beforeEach(() => {
  backend.alerts = ALERTS;
  backend.calls = 0;
  backend.paths = [];
  backend.fail = false;
  backend.gate = null;
  useAlertStore.getState().reset();
});
afterEach(() => cleanup());

describe('alert helpers', () => {
  it('counts one list everywhere: every alert the API sent, never a routine (info) turn', () => {
    // the API already scopes alerts to the viewer; an info-level one (from an older API) never counts
    expect(visibleAlerts(ALERTS).map(a => a.id)).toEqual(['late', 'soon', 'watch']);
  });

  it('has nothing for the roles outside the workflow', () => {
    expect(hasAlertCentre('SOR')).toBe(false);
    expect(hasAlertCentre('TP')).toBe(false);
    expect(hasAlertCentre('CE')).toBe(true);
    expect(hasAlertCentre(undefined)).toBe(false);
  });

  it('says how long a turn has waited', () => {
    expect(waitingText(ALERTS[2])).toBe('En attente depuis 1 jour');
    expect(waitingText({ ...ALERTS[2], days: 0 })).toBe('Arrivé aujourd’hui');
    expect(waitingText(ALERTS[0])).toBeUndefined();
  });
});

describe('header alert button', () => {
  it('shows the count and, opened, the most urgent alerts with a way to the centre', async () => {
    backend.alerts = FOR_SM;
    signIn('SM');
    render(<AlertsPopover />);
    const button = await screen.findByRole('button', { name: 'Alertes, 2 à traiter dont des critiques' });
    fireEvent.click(button);
    expect(await screen.findByText('Lancement prévu dépassé de 9 jours')).toBeTruthy();
    // a routine turn is in the inbox, never in the panel: the panel's list is the badge's count
    expect(screen.queryByText('Examiner le DAO')).toBeNull();
    expect(screen.getByText('2 au total')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Lancement prévu dépassé/ }).getAttribute('href')).toBe('/dao/p-late');
    expect(screen.getByRole('link', { name: 'Ouvrir le centre d’alertes' }).getAttribute('href')).toBe('/alertes');
  });

  it('downloads only the most urgent alerts, and counts all of them; /alertes reads the whole list', async () => {
    backend.alerts = Array.from({ length: 9 }, (_, i) =>
      alert(`c${i}`, {
        type: 'LAUNCH_LATE',
        category: 'overdue',
        severity: i < 2 ? 'critical' : 'warning',
        message: `Alerte ${i}`,
      })
    );
    signIn('SM');
    render(<AlertsPopover />);
    fireEvent.click(await screen.findByRole('button', { name: 'Alertes, 9 à traiter dont des critiques' }));
    expect(await screen.findByText('9 au total')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Voir les 9 alertes' })).toBeTruthy();
    expect(screen.queryByText('Alerte 6')).toBeNull(); // only the first 6 came
    expect(backend.paths.every(p => p === 'alerts?top=6')).toBe(true);

    // a page listing every alert gets the whole list while it is open
    const { useFullAlertList } = await import('@/stores/alert-store');
    function FullList() {
      useFullAlertList();
      return <p>{useAlertStore(s => (s.complete ? `${s.alerts.length} chargées` : 'partiel'))}</p>;
    }
    render(<FullList />);
    expect(await screen.findByText('9 chargées')).toBeTruthy();
    expect(backend.paths).toContain('alerts');
  });

  it('says when there is nothing', async () => {
    backend.alerts = [];
    signIn('CE');
    render(<AlertsPopover />);
    fireEvent.click(await screen.findByRole('button', { name: 'Alertes' }));
    expect(await screen.findByText('Aucune alerte')).toBeTruthy();
  });

  it('is not shown, and asks nothing, for SOR and TP', async () => {
    signIn('TP');
    const { container } = render(<AlertsPopover />);
    await new Promise(r => setTimeout(r, 20));
    expect(container.textContent).toBe('');
    expect(backend.calls).toBe(0);
  });

  it('a failed load is said, not shown as "no alert"', async () => {
    backend.fail = true;
    signIn('SM');
    render(<AlertsPopover />);
    fireEvent.click(await screen.findByRole('button', { name: 'Alertes' }));
    expect(await screen.findByText(/n’ont pas pu être chargées/)).toBeTruthy();
    expect(screen.queryByText('Aucune alerte')).toBeNull();
  });
});

describe('dashboard digest', () => {
  it('lists what is late, blocked or close, not the routine turns the inbox shows', async () => {
    backend.alerts = FOR_SM;
    signIn('SM');
    render(<AlertsDigest user={useAuthStore.getState().user!} />);
    await screen.findByText('Alertes prioritaires');
    expect(screen.getByText('Lancement prévu dépassé de 9 jours')).toBeTruthy();
    expect(screen.getByText('Approbation : échéance dans 3 jours')).toBeTruthy();
    expect(screen.queryByText('Examiner le DAO')).toBeNull();
    // the same number as the header's badge
    expect(screen.getByText('(2)')).toBeTruthy();
  });

  it('says when it shows only the most urgent, with the same total as the badge', async () => {
    backend.alerts = Array.from({ length: 6 }, (_, i) =>
      alert(`w${i}`, { type: 'MILESTONE_SOON', category: 'deadline', severity: 'warning', message: `Échéance ${i}` })
    );
    signIn('SM');
    render(<AlertsDigest user={useAuthStore.getState().user!} />);
    await screen.findByText('(les 4 plus urgentes sur 6)');
    expect(screen.getAllByText(/^Échéance \d$/)).toHaveLength(4);
    expect(screen.getByRole('link', { name: /Voir les 6 alertes/ }).getAttribute('href')).toBe('/alertes');
  });

  it('supervision sees every service’s, with who has to act', async () => {
    signIn('Admin');
    render(<AlertsDigest user={useAuthStore.getState().user!} />);
    await screen.findByText('Message watch');
    expect(screen.getAllByText(/À faire par : /).length).toBeGreaterThan(0);
  });

  it('takes no room when nothing is urgent', async () => {
    backend.alerts = [ALERTS[2]];
    signIn('SM');
    const { container } = render(<AlertsDigest user={useAuthStore.getState().user!} />);
    await waitFor(() => expect(useAlertStore.getState().loaded).toBe(true));
    expect(container.textContent).toBe('');
  });
});

describe('freshness after an action', () => {
  it('a background refresh within 30 s is skipped, a change is always re-read', async () => {
    await useAlertStore.getState().refresh();
    await useAlertStore.getState().refresh(); // focus, timer, a page mounting
    expect(backend.calls).toBe(1);

    backend.alerts = []; // the user acted: the dossier moved on
    invalidateAlerts();
    await waitFor(() => expect(useAlertStore.getState().alerts).toEqual([]));
    expect(backend.calls).toBe(2);
  });

  it('a change made while a request is on its way is read again after it', async () => {
    let open!: () => void;
    backend.gate = new Promise(resolve => (open = resolve));
    const first = useAlertStore.getState().refresh(); // read the dossier before the action
    backend.alerts = []; // the action lands meanwhile
    invalidateAlerts();
    backend.gate = null;
    open();
    await first;
    await waitFor(() => expect(backend.calls).toBe(2));
    await waitFor(() => expect(useAlertStore.getState().alerts).toEqual([]));
  });
});
