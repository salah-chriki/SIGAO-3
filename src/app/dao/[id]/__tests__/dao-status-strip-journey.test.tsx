import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Project, User } from '@/lib/types';
import type { Hold, Journey } from '@/lib/follow-up';

const hold = (overrides: Partial<Hold> = {}): Hold => ({
  party: 'CE',
  kind: 'service',
  label: 'Contrôleur d’État',
  step: 'Viser le DAO',
  since: '2026-10-20',
  workingDays: 9,
  calendarDays: 15,
  level: 'warning',
  warningDays: 7,
  criticalDays: 14,
  warningAt: '2026-10-29',
  criticalAt: '2026-11-09',
  defaultThresholds: true,
  provisionalHolidays: false,
  draft: false,
  marketIds: [],
  ...overrides,
});

let journey: Journey | null | undefined = null;
let search = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }));
vi.mock('@/components/shared/journey-context', () => ({ useJourney: () => journey }));
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const { DaoStatusStrip } = await import('../components/dao-status-strip');

const project = {
  id: 'p1',
  name: 'Nettoyage',
  stage: 'VALIDATION_CE',
  dao: { revisions: [] },
  history: [],
  markets: [],
} as unknown as Project;
const withJourney = (holders: Hold[]): Journey => ({
  followUp: {
    holders,
    stageEnteredAt: '2026-10-20',
    stageEnteredReconstructed: false,
    stageEnteredInferred: false,
    totalWorkingDays: 30,
    totalCalendarDays: 44,
    level: holders[0]?.level ?? 'normal',
    finished: false,
  },
  steps: [
    {
      id: 's1',
      toStage: 'ELABORATION',
      at: '2026-09-20',
      recordedAt: '2026-09-20',
      kind: 'creation',
      reconstructed: false,
      inferred: false,
      visit: 1,
      workingDays: 3,
      calendarDays: 5,
      current: false,
    },
  ],
  returns: 0,
});

describe('DaoStatusStrip with the journey', () => {
  it('answers where, who, since when and whether it is late, with the day it becomes blocked', () => {
    journey = withJourney([hold()]);
    render(
      <DaoStatusStrip
        project={project}
        user={{ id: 'u', role: 'SM', permissions: ['AccessAOHistory'] } as unknown as User}
      />
    );
    const region = screen.getByRole('region', { name: 'Où en est le dossier' });
    expect(within(region).getByText('Validation CE')).toBeInTheDocument();
    expect(within(region).getByText('Chez')).toBeInTheDocument();
    expect(within(region).getByText('Contrôleur d’État')).toBeInTheDocument();
    expect(within(region).getByText('9 j. ouvrés')).toBeInTheDocument();
    expect(within(region).getByText('Attente longue')).toBeInTheDocument();
    expect(within(region).getByText('bloqué à partir du 09/11/2026')).toBeInTheDocument();
    // the thresholds are on the level's tooltip, not a line of their own on every dossier
    expect(within(region).getByText('Attente longue')).toHaveAttribute(
      'title',
      expect.stringMatching(/Attente longue à partir de 7 j\. ouvrés, bloqué à partir de 14 \(seuils par défaut\)/)
    );
    expect(within(region).queryByText(/^Seuils/)).not.toBeInTheDocument();
    // one line per holder: no « Traitement en cours depuis » repeating the wait while the dossier is open
    expect(within(region).queryByText(/Traitement en cours depuis/)).not.toBeInTheDocument();
    expect(within(region).getByRole('link', { name: /Voir le parcours/ })).toHaveAttribute('href', '/dao/p1/parcours');
    // the holder already says who acts: the inbox line is not repeated
    expect(within(region).queryByText(/En attente de/)).not.toBeInTheDocument();
  });

  it('sends the open tab along to the parcours, so its back link returns there', () => {
    journey = withJourney([hold()]);
    search = 'tab=documents';
    render(<DaoStatusStrip project={project} user={{ id: 'u', role: 'Admin' } as unknown as User} />);
    search = '';
    expect(screen.getByRole('link', { name: /Voir le parcours/ })).toHaveAttribute(
      'href',
      '/dao/p1/parcours?tab=documents'
    );
  });

  it('says « Vous » to the holder and warns when an estimated holiday is counted', () => {
    journey = withJourney([
      hold({ party: 'SM', label: 'Service des marchés', level: 'normal', provisionalHolidays: true }),
    ]);
    render(<DaoStatusStrip project={project} user={{ id: 'u', role: 'SM', permissions: [] } as unknown as User} />);
    expect(screen.getByText('Vous')).toBeInTheDocument();
    expect(screen.getByText('Délai de traitement :')).toBeInTheDocument();
    expect(screen.getByText('Dans les délais')).toBeInTheDocument();
    expect(screen.getByText('attente longue à partir du 29/10/2026')).toBeInTheDocument();
    expect(screen.getByText(/jour férié provisoire/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Voir le parcours/ })).not.toBeInTheDocument();
  });

  it('says « Contractualisé » once every market has its ordre de service, with the date and the whole duration', () => {
    const base = withJourney([]);
    journey = {
      ...base,
      followUp: { ...base.followUp, finished: true, contracted: true, contractedAt: '2026-11-14T00:00:00' },
    };
    const contracting = { ...project, stage: 'CONTRACTING', markets: [{ stage: 'EXECUTION' }] } as unknown as Project;
    render(<DaoStatusStrip project={contracting} user={{ id: 'u', role: 'ST', permissions: [] } as unknown as User} />);
    const region = screen.getByRole('region', { name: 'Où en est le dossier' });
    expect(within(region).getByText('Contractualisé')).toBeInTheDocument();
    expect(within(region).queryByText('Contractualisation')).not.toBeInTheDocument();
    expect(within(region).getByText('le 14/11/2026')).toBeInTheDocument();
    expect(
      within(region).getByText(/le dossier est contractualisé, le suivi dans SIGAO est terminé/)
    ).toBeInTheDocument();
    expect(within(region).getByText('Durée du traitement :')).toBeInTheDocument();
  });
  it('shows a placeholder while the journey loads, not the history fallback it would then replace', () => {
    journey = undefined;
    render(<DaoStatusStrip project={project} user={{ id: 'u', role: 'ST', permissions: [] } as unknown as User} />);
    const region = screen.getByRole('region', { name: 'Où en est le dossier' });
    expect(within(region).getByRole('status')).toHaveTextContent('Chargement du suivi du dossier');
    expect(within(region).queryByText(/En attente de/)).not.toBeInTheDocument();
    expect(within(region).queryByText(/Dernière activité/)).not.toBeInTheDocument();
  });
});
