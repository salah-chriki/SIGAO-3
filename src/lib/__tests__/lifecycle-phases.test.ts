import { describe, expect, it } from 'vitest';
import { PHASES } from '../lifecycle-phases';

// One definition of the phases for the stage tracker, the /daos phase filter and the alerts. SIGAO-API
// DaoFollowUp.PhaseStages holds the same lists (FollowUpFilterTests pins them there): change both together.
describe('PHASES', () => {
  const byFilter = (value: string) => PHASES.find(p => p.filter?.value === value)?.stages;

  it('Préparation runs until the DAO is published, « Prêt pour publication » included', () => {
    expect(byFilter('PHASE_PREPARATION')).toEqual([
      'ELABORATION',
      'VALIDATION_SM',
      'VALIDATION_CE',
      'VALIDATION_ESTIMATION_SB',
      'READY_FOR_PUBLICATION',
    ]);
  });

  it('Passation runs from the call for bids to contractualisation', () => {
    expect(byFilter('PHASE_PASSATION')).toEqual(['TENDERING', 'AWARDING', 'CONTRACTING']);
  });

  it('only the circuit’s phases are offered as filters', () => {
    expect(PHASES.filter(p => p.filter).map(p => p.filter!.label)).toEqual(['Préparation', 'Passation']);
  });
});
