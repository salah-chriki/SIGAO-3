/**
 * Characterization of the ProjectSummary guard and transforms in models/project.ts (cleanup hotspot #8).
 * Pins current behavior, quirks included, before the types barrel is untangled. Do not "fix" an expectation
 * here: a quirk that turns out to be a bug goes to cleanup/BUGS-FOUND.md and gets fixed separately.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isProjectSummary,
  isProjectSummaryArray,
  transformAndValidateProjectSummaryArray,
  transformToProjectSummary,
} from '@/models/project';

function summary(overrides: Record<string, unknown> = {}, dao: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    name: 'Nettoyage',
    initiatorId: 'st1',
    divisionId: 'div-a',
    directionId: 'dir-a',
    stage: 'TENDERING',
    initiator: { name: 'ST One' },
    createdAt: '2026-01-02T08:00:00Z',
    updatedAt: '2026-01-03T08:00:00Z',
    dao: { estimatedBudget: 1000, documentsCount: 2, lotsCount: 1, ...dao },
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('isProjectSummary', () => {
  it('accepts a minimal valid summary', () => {
    expect(isProjectSummary(summary())).toBe(true);
  });

  it.each([undefined, null, 0, 'p1', true])('rejects a non-object (%s)', value => {
    expect(isProjectSummary(value)).toBe(false);
  });

  it.each(['id', 'name', 'initiatorId', 'divisionId', 'directionId', 'stage'])(
    'rejects when the required string %s is missing or not a string',
    field => {
      expect(isProjectSummary(summary({ [field]: undefined }))).toBe(false);
      expect(isProjectSummary(summary({ [field]: 42 }))).toBe(false);
      expect(isProjectSummary(summary({ [field]: '' }))).toBe(true); // empty strings pass
    }
  );

  it.each(['createdAt', 'updatedAt'])('%s: accepts a parseable string or a Date, rejects the rest', field => {
    expect(isProjectSummary(summary({ [field]: new Date('2026-01-01') }))).toBe(true);
    expect(isProjectSummary(summary({ [field]: '2026-01-01' }))).toBe(true);
    expect(isProjectSummary(summary({ [field]: 'not a date' }))).toBe(false);
    expect(isProjectSummary(summary({ [field]: new Date('nope') }))).toBe(true); // an invalid Date object passes
    expect(isProjectSummary(summary({ [field]: 1767225600000 }))).toBe(false); // epoch numbers are rejected
    expect(isProjectSummary(summary({ [field]: '' }))).toBe(false);
    expect(isProjectSummary(summary({ [field]: undefined }))).toBe(false);
  });

  it('requires a dao object with numeric estimatedBudget and documentsCount', () => {
    expect(isProjectSummary(summary({ dao: undefined }))).toBe(false);
    expect(isProjectSummary(summary({ dao: null }))).toBe(false);
    expect(isProjectSummary(summary({ dao: 'dao' }))).toBe(false);
    expect(isProjectSummary(summary({}, { estimatedBudget: '1000' }))).toBe(false);
    expect(isProjectSummary(summary({}, { documentsCount: undefined }))).toBe(false);
    expect(isProjectSummary(summary({}, { estimatedBudget: Number.NaN }))).toBe(true); // NaN is a number
  });

  it('does not check dao.lotsCount', () => {
    expect(isProjectSummary(summary({}, { lotsCount: undefined }))).toBe(true);
    expect(isProjectSummary(summary({}, { lotsCount: 'three' }))).toBe(true);
  });

  it('dao.reference: optional, null allowed, otherwise a string', () => {
    expect(isProjectSummary(summary({}, { reference: null }))).toBe(true);
    expect(isProjectSummary(summary({}, { reference: '12/2026' }))).toBe(true);
    expect(isProjectSummary(summary({}, { reference: 12 }))).toBe(false);
  });

  it('dao.expectedLaunchDate: optional, null allowed, parseable string or Date', () => {
    expect(isProjectSummary(summary({}, { expectedLaunchDate: null }))).toBe(true);
    expect(isProjectSummary(summary({}, { expectedLaunchDate: '2026-07-01' }))).toBe(true);
    expect(isProjectSummary(summary({}, { expectedLaunchDate: new Date('2026-07-01') }))).toBe(true);
    expect(isProjectSummary(summary({}, { expectedLaunchDate: 'soon' }))).toBe(false);
    expect(isProjectSummary(summary({}, { expectedLaunchDate: 20260701 }))).toBe(false);
  });

  it('awardedBid: optional, null allowed, otherwise needs string id and companyName', () => {
    expect(isProjectSummary(summary({ awardedBid: null }))).toBe(true);
    expect(isProjectSummary(summary({ awardedBid: { id: 'b1', companyName: 'ACME' } }))).toBe(true);
    expect(isProjectSummary(summary({ awardedBid: { id: 'b1' } }))).toBe(false);
    expect(isProjectSummary(summary({ awardedBid: { companyName: 'ACME' } }))).toBe(false);
    expect(isProjectSummary(summary({ awardedBid: 'b1' }))).toBe(false);
  });

  it('execution: optional, null allowed, otherwise needs a string status', () => {
    expect(isProjectSummary(summary({ execution: null }))).toBe(true);
    expect(isProjectSummary(summary({ execution: { status: 'En cours' } }))).toBe(true);
    expect(isProjectSummary(summary({ execution: {} }))).toBe(false);
    expect(isProjectSummary(summary({ execution: 'En cours' }))).toBe(false);
  });

  it('projectMasterId: optional string, and null is REJECTED (unlike the other optional fields)', () => {
    expect(isProjectSummary(summary({ projectMasterId: 'pm1' }))).toBe(true);
    expect(isProjectSummary(summary({ projectMasterId: undefined }))).toBe(true);
    expect(isProjectSummary(summary({ projectMasterId: null }))).toBe(false);
    expect(isProjectSummary(summary({ projectMasterId: 7 }))).toBe(false);
  });

  it('rejects functions that carry the right properties (the typeof "object" checks)', () => {
    // defineProperty, not Object.assign: a function’s own `name` is read-only
    const fn = (props: Record<string, unknown>) =>
      Object.entries(props).reduce(
        (f, [k, value]) => Object.defineProperty(f, k, { value, enumerable: true }),
        (() => {}) as object
      );
    const s = summary();
    expect(isProjectSummary(fn(s))).toBe(false);
    expect(isProjectSummary(summary({ dao: fn(s.dao) }))).toBe(false);
    expect(isProjectSummary(summary({ awardedBid: fn({ id: 'b1', companyName: 'ACME' }) }))).toBe(false);
    expect(isProjectSummary(summary({ execution: fn({ status: 'En cours' }) }))).toBe(false);
  });

  it('ignores unknown fields', () => {
    expect(isProjectSummary(summary({ extra: { anything: true } }))).toBe(true);
  });
});

describe('transformToProjectSummary', () => {
  it('turns string createdAt/updatedAt into Dates and keeps everything else', () => {
    const out = transformToProjectSummary(summary({ extra: 1 }, { expectedLaunchDate: '2026-07-01' }));
    expect(out.createdAt).toBeInstanceOf(Date);
    expect(out.createdAt.toISOString()).toBe('2026-01-02T08:00:00.000Z');
    expect(out.updatedAt.toISOString()).toBe('2026-01-03T08:00:00.000Z');
    expect(out.dao.expectedLaunchDate).toBe('2026-07-01'); // calendar date stays raw
    expect(out.dao.documentsCount).toBe(2);
    expect((out as unknown as { extra: number }).extra).toBe(1);
  });

  it('leaves Date values as the same instances', () => {
    const created = new Date('2026-01-01T00:00:00Z');
    const updated = new Date('2026-01-05T00:00:00Z');
    const out = transformToProjectSummary(summary({ createdAt: created, updatedAt: updated }));
    expect(out.createdAt).toBe(created);
    expect(out.updatedAt).toBe(updated);
  });

  it('copies dao into a new object and adds an explicit expectedLaunchDate key', () => {
    const input = summary();
    const out = transformToProjectSummary(input);
    expect(out.dao).not.toBe(input.dao);
    expect('expectedLaunchDate' in out.dao).toBe(true);
    expect(out.dao.expectedLaunchDate).toBeUndefined();
  });

  it('throws when dao is missing', () => {
    expect(() => transformToProjectSummary({ createdAt: 'x', updatedAt: 'y' })).toThrow(TypeError);
  });
});

describe('isProjectSummaryArray', () => {
  it('is true for an empty array and for all-valid arrays, false otherwise', () => {
    expect(isProjectSummaryArray([])).toBe(true);
    expect(isProjectSummaryArray([summary(), summary({ id: 'p2' })])).toBe(true);
    expect(isProjectSummaryArray([summary(), summary({ id: 2 })])).toBe(false);
    expect(isProjectSummaryArray(summary())).toBe(false);
  });
});

describe('transformAndValidateProjectSummaryArray', () => {
  it('transforms every item', () => {
    const out = transformAndValidateProjectSummaryArray([summary(), summary({ id: 'p2' })]);
    expect(out.map(p => p.id)).toEqual(['p1', 'p2']);
    expect(out[1].createdAt).toBeInstanceOf(Date);
  });

  it('throws on a non-array, naming the received type', () => {
    expect(() => transformAndValidateProjectSummaryArray({})).toThrow('Expected array but received: object');
    expect(() => transformAndValidateProjectSummaryArray(null)).toThrow('Expected array but received: object');
    expect(() => transformAndValidateProjectSummaryArray('x')).toThrow('Expected array but received: string');
  });

  it('throws on the first invalid item, with its index, and logs it', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = summary({ id: 3 });
    expect(() => transformAndValidateProjectSummaryArray([summary(), bad, summary({ stage: 1 })])).toThrow(
      'Invalid data format at index 1 - data does not match ProjectSummary interface'
    );
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('Invalid ProjectSummary at index 1:', bad);
  });
});
