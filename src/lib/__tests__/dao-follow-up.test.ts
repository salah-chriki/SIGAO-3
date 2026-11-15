import { describe, expect, it } from 'vitest';
import { isReturnedForCorrection, launchDaysLate, isContracted } from '../dao-follow-up';

// Same cases as SIGAO-API DaoFollowUp.IsLaunchLate / IsReturnedForCorrection
const today = new Date(2026, 10, 14, 15, 30); // 14/11/2026, afternoon

describe('launchDaysLate', () => {
  it('counts the days past a planned launch while the AO is not launched', () => {
    expect(launchDaysLate('VALIDATION_CE', '2026-11-10T00:00:00', today)).toBe(4);
    expect(launchDaysLate('READY_FOR_PUBLICATION', '2026-11-13', today)).toBe(1);
  });

  it('is not late on the planned day itself or before', () => {
    expect(launchDaysLate('ELABORATION', '2026-11-14T00:00:00', today)).toBeUndefined();
    expect(launchDaysLate('ELABORATION', '2026-12-01', today)).toBeUndefined();
  });

  it('ignores the time zone of a midnight UTC date', () => {
    expect(launchDaysLate('ELABORATION', '2026-11-13T00:00:00Z', today)).toBe(1);
  });

  it('is never late once the AO is launched', () => {
    for (const stage of ['TENDERING', 'AWARDING', 'CONTRACTING', 'CLOSED']) {
      expect(launchDaysLate(stage, '2026-01-01', today)).toBeUndefined();
    }
  });

  it('needs a real date', () => {
    expect(launchDaysLate('ELABORATION', undefined, today)).toBeUndefined();
    expect(launchDaysLate('ELABORATION', '0001-01-01T00:00:00', today)).toBeUndefined();
    expect(launchDaysLate('ELABORATION', 'pas une date', today)).toBeUndefined();
  });
});

describe('isReturnedForCorrection', () => {
  it('is an elaboration with remarks', () => {
    expect(isReturnedForCorrection('ELABORATION', 2)).toBe(true);
    expect(isReturnedForCorrection('ELABORATION', 0)).toBe(false);
    expect(isReturnedForCorrection('VALIDATION_SM', 1)).toBe(false);
  });
});

describe('isContracted', () => {
  const market = (stage: string) => ({ stage });
  it('every market past contracting, at CONTRACTING: the circuit is over', () => {
    expect(isContracted({ stage: 'CONTRACTING', markets: [market('EXECUTION'), market('EXECUTION')] })).toBe(true);
  });
  it('a market still in contracting, or no market yet: not over', () => {
    expect(isContracted({ stage: 'CONTRACTING', markets: [market('EXECUTION'), market('CONTRACTING')] })).toBe(false);
    expect(isContracted({ stage: 'CONTRACTING', markets: [] })).toBe(false);
    expect(isContracted({ stage: 'AWARDING', markets: [market('EXECUTION')] })).toBe(false);
  });
  it('the API follow-up decides when it says so', () => {
    expect(isContracted({ stage: 'CONTRACTING', markets: [], followUp: { contracted: true } })).toBe(true);
    expect(
      isContracted({ stage: 'CONTRACTING', markets: [market('EXECUTION')], followUp: { contracted: false } })
    ).toBe(false);
  });
});
