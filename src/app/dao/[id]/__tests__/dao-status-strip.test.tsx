import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Project, User } from '@/lib/types';
import { DaoStatusStrip, currentOwners } from '../components/dao-status-strip';

const now = new Date('2026-11-04T10:00:00Z');
const project = (overrides: Partial<Project> = {}) =>
  ({
    id: 'p1',
    name: 'Nettoyage des chambres froides',
    stage: 'VALIDATION_SM',
    dao: { title: 'Nettoyage', revisions: [] },
    history: [{ id: 'h1', action: 'DAO_SUBMITTED_SM', actionDate: '2026-10-20', timestamp: '2026-10-20T09:00:00Z' }],
    markets: [],
    ...overrides,
  }) as unknown as Project;
const user = (role: string) => ({ id: 'u1', role }) as User;

describe('currentOwners', () => {
  it('follows the inbox rules', () => {
    expect(currentOwners(project())).toEqual([{ role: 'SM', action: 'Valider le DAO', kind: 'action' }]);
  });

  it('names the SM during the tender period and the award', () => {
    expect(currentOwners(project({ stage: 'TENDERING' }))[0].role).toBe('SM');
    expect(currentOwners(project({ stage: 'AWARDING' }))).toEqual([
      { role: 'SM', action: 'Attribuer les lots', kind: 'action' },
    ]);
  });
});

describe('DaoStatusStrip', () => {
  it('tells the role that holds the dossier that it is their turn, with the wait since the last activity (not judged without the journey)', () => {
    render(<DaoStatusStrip project={project()} user={user('SM')} now={now} />);
    expect(screen.getByRole('region', { name: 'Où en est le dossier' })).toBeInTheDocument();
    expect(screen.getByText('Validation SM')).toBeInTheDocument();
    expect(screen.getByText('À vous : Valider le DAO')).toBeInTheDocument();
    expect(screen.getByText(/Dernière activité le 20 octobre 2026 \(il y a 15 j\)/)).toBeInTheDocument();
    // 15 calendar days alone is not « Attente longue »: that level comes from the journey (stage thresholds, working days)
    expect(screen.queryByText('Attente longue')).not.toBeInTheDocument();
  });

  it('tells everyone else who holds it', () => {
    render(<DaoStatusStrip project={project()} user={user('Consultant')} now={now} />);
    expect(screen.queryByText(/À vous/)).not.toBeInTheDocument();
    expect(screen.getByText('SM')).toBeInTheDocument();
    expect(screen.getByText('Valider le DAO')).toBeInTheDocument();
  });

  it('flags a dossier sent back for corrections', () => {
    const returned = project({ stage: 'ELABORATION', dao: { revisions: [{ id: 'r1' }] } as never });
    render(<DaoStatusStrip project={returned} user={user('ST')} now={now} />);
    expect(screen.getByText('Retourné pour corrections')).toBeInTheDocument();
    expect(screen.getByText('À vous : Corriger le DAO retourné')).toBeInTheDocument();
  });

  it('says a closed dossier needs nothing, and an unsuccessful one is labelled so', () => {
    const closed = project({
      stage: 'CLOSED',
      history: [{ id: 'h', action: 'TENDER_UNSUCCESSFUL', timestamp: '2026-10-01T00:00:00Z' }] as never,
    });
    render(<DaoStatusStrip project={closed} user={user('SM')} now={now} />);
    expect(screen.getByText('Infructueux')).toBeInTheDocument();
    expect(screen.getByText('Dossier clôturé : aucune action en attente.')).toBeInTheDocument();
    expect(screen.queryByText(/Dernière activité/)).not.toBeInTheDocument();
  });
});
