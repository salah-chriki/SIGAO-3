import { describe, expect, it } from 'vitest';
import { monthlyCounts, unitsPerDot } from '../monthly-counts';

const NOW = new Date(2026, 11, 28);

describe('monthlyCounts', () => {
  it('counts per calendar month, oldest first, ending with the current month', () => {
    const months = monthlyCounts(['2026-12-02T10:00:00', '2026-12-20T10:00:00', '2026-10-05T10:00:00'], NOW, 3);
    expect(months?.map(m => m.value)).toEqual([1, 0, 2]);
    expect(months?.[2].label).toBe('déc. 2026');
  });

  it('leaves out months before the window', () => {
    expect(monthlyCounts(['2020-01-01T10:00:00'], NOW, 2)?.map(m => m.value)).toEqual([0, 0]);
  });

  it('is null when no date is recorded', () => {
    expect(monthlyCounts([undefined, null, '0001-01-01T00:00:00', 'x'], NOW)).toBeNull();
  });
});

describe('unitsPerDot', () => {
  it.each([
    [0, 1],
    [6, 1],
    [7, 2],
    [30, 5],
    [61, 20],
  ])('max %i → %i', (max, expected) => {
    expect(unitsPerDot(max, 6)).toBe(expected);
  });
});
