import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StageProgress } from '../stage-progress';

describe('StageProgress', () => {
  it('shows only the stage-by-stage tracker, with the current stage announced', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} />);
    expect(screen.queryByRole('list', { name: 'Avancement du dossier' })).toBeNull();
    expect(screen.queryByText('Voir le détail des étapes')).toBeNull();
    const detail = screen.getByRole('region', { name: 'Détail des étapes du dossier' });
    const current = detail.querySelector('[aria-current="step"]');
    expect(current).toHaveTextContent('Attribution, en cours');
    // A static marker: the current stage no longer spins like a loading indicator
    expect(detail.querySelector('.animate-spin')).toBeNull();
  });

  it('says when an unsuccessful tender was closed', () => {
    const history = [
      { id: 'h1', action: 'DAO_CREATED', stage: 'ELABORATION', timestamp: '2026-01-01T00:00:00Z' },
      { id: 'h2', action: 'TENDER_PUBLISHED', stage: 'TENDERING', timestamp: '2026-02-01T00:00:00Z' },
      { id: 'h3', action: 'TENDER_UNSUCCESSFUL', stage: 'CLOSED', timestamp: '2026-03-01T00:00:00Z' },
    ] as never;
    render(<StageProgress currentStage="CLOSED" history={history} />);
    expect(screen.getByText("Appel d’offres déclaré infructueux : dossier clôturé.")).toBeInTheDocument();
  });
});
