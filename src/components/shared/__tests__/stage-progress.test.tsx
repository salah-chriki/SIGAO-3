import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StageProgress } from '../stage-progress';

const NOW_HISTORY = [
  { id: 'h1', userId: 'u', action: 'DAO_CREATED', stage: 'ELABORATION', timestamp: '2026-01-01T10:00:00Z' },
  { id: 'h2', userId: 'u', action: 'DAO_SUBMITTED_SM', stage: 'VALIDATION_SM', timestamp: '2026-01-05T10:00:00Z' },
  { id: 'h3', userId: 'u', action: 'DAO_RETURNED_TO_ST', stage: 'ELABORATION', timestamp: '2026-01-07T10:00:00Z' },
  { id: 'h4', userId: 'u', action: 'DAO_SUBMITTED_SM', stage: 'VALIDATION_SM', timestamp: '2026-01-10T10:00:00Z' },
] as never;

describe('StageProgress', () => {
  it('shows the stage-by-stage tracker, with the current stage announced', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} />);
    const detail = screen.getByRole('region', { name: 'Détail des étapes du dossier' });
    const current = detail.querySelector('[aria-current="step"]');
    expect(current).toHaveTextContent('Attribution, en cours');
    // A static marker: the current stage does not spin like a loading indicator
    expect(detail.querySelector('.animate-spin')).toBeNull();
  });

  it('stops at contractualisation and says so', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} />);
    expect(screen.queryByText('Exécution')).toBeNull();
    expect(screen.queryByText('Liquidation')).toBeNull();
    expect(screen.getByText(/s’arrête à la contractualisation/)).toBeInTheDocument();
    expect(screen.getByText('Étape 7 sur 8')).toBeInTheDocument();
  });

  it('shows returns for corrections as passages', () => {
    render(<StageProgress currentStage="VALIDATION_SM" history={NOW_HISTORY} />);
    expect(screen.getAllByText('2 passages')).toHaveLength(2);
  });

  it('opens the actions of a stage when stages can be selected, and only for stages with actions', () => {
    const onSelectStage = vi.fn();
    render(<StageProgress currentStage="VALIDATION_SM" history={NOW_HISTORY} onSelectStage={onSelectStage} />);
    const detail = screen.getByRole('region', { name: 'Détail des étapes du dossier' });
    const buttons = within(detail).getAllByRole('button');
    expect(buttons).toHaveLength(2); // Élaboration and Validation SM have actions, the rest none
    fireEvent.click(within(detail).getByRole('button', { name: /Validation SM\s*, en cours/ }));
    expect(onSelectStage).toHaveBeenCalledWith('VALIDATION_SM');
  });

  it('without a handler, no stage is clickable', () => {
    render(<StageProgress currentStage="VALIDATION_SM" history={NOW_HISTORY} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('says where an unsuccessful tender stopped', () => {
    const history = [
      { id: 'h1', userId: 'u', action: 'DAO_CREATED', stage: 'ELABORATION', timestamp: '2026-01-01T00:00:00Z' },
      { id: 'h2', userId: 'u', action: 'TENDER_PUBLISHED', stage: 'TENDERING', timestamp: '2026-02-01T00:00:00Z' },
      { id: 'h3', userId: 'u', action: 'TENDER_UNSUCCESSFUL', stage: 'CLOSED', timestamp: '2026-03-01T00:00:00Z' },
    ] as never;
    render(<StageProgress currentStage="CLOSED" history={history} />);
    expect(screen.getByText(/Déclaré infructueux le 1 mars 2026 à l’étape «\sAppel d’offres\s»/)).toBeInTheDocument();
    const detail = screen.getByRole('region', { name: 'Détail des étapes du dossier' });
    expect(detail).toHaveTextContent('Appel d’offres, arrêtée : appel d’offres infructueux');
    expect(detail).toHaveTextContent('Attribution, non atteinte');
  });

  it('folded (the DAO page): heading and summary only, the stages open on demand', () => {
    render(<StageProgress currentStage="AWARDING" history={[]} collapsible />);
    const toggle = screen.getByRole('button', { name: 'Étapes du dossier' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // the stages are there for the toggle to show, hidden until then
    expect(
      screen.getByRole('region', { name: 'Détail des étapes du dossier' }).querySelector('ol')?.closest('[hidden]')
    ).not.toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('region', { name: 'Détail des étapes du dossier' }).querySelector('[aria-current="step"]')
    ).toBeVisible();
  });
});
