import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StageProgress } from '../stage-progress';

describe('StageProgress', () => {
  it('marks the current phase as the current step and names the stage', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} />);
    const steps = within(screen.getByRole('list', { name: 'Avancement du dossier' })).getAllByRole('listitem');
    expect(steps).toHaveLength(4);
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).toHaveTextContent('Étape 7 sur 11 : Attribution');
    expect(steps[0]).toHaveTextContent('terminée');
    expect(steps[2]).toHaveTextContent('à venir');
  });

  it('keeps the full stage-by-stage tracker behind a disclosure, with the current stage announced', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} />);
    expect(screen.getByText('Voir le détail des étapes')).toBeInTheDocument();
    const detail = screen.getByRole('region', { name: 'Détail des étapes du dossier' });
    const current = detail.querySelector('[aria-current="step"]');
    expect(current).toHaveTextContent('Attribution, en cours');
    // A static marker: the current stage no longer spins like a loading indicator
    expect(detail.querySelector('.animate-spin')).toBeNull();
  });

  it('shows the phases an unsuccessful tender never reached', () => {
    const history = [
      { id: 'h1', action: 'DAO_CREATED', stage: 'ELABORATION', timestamp: '2026-01-01T00:00:00Z' },
      { id: 'h2', action: 'TENDER_PUBLISHED', stage: 'TENDERING', timestamp: '2026-02-01T00:00:00Z' },
      { id: 'h3', action: 'TENDER_UNSUCCESSFUL', stage: 'CLOSED', timestamp: '2026-03-01T00:00:00Z' },
    ] as never;
    render(<StageProgress currentStage="CLOSED" history={history} />);
    const steps = within(screen.getByRole('list', { name: 'Avancement du dossier' })).getAllByRole('listitem');
    expect(steps[1]).toHaveTextContent('terminée');
    expect(steps[2]).toHaveTextContent('non atteinte');
    expect(screen.getByText("Appel d'offres déclaré infructueux : dossier clôturé.")).toBeInTheDocument();
  });
});
