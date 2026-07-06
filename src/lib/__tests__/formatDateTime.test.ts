import { describe, it, expect } from 'vitest';
import { toApiDate, parseApiDate } from '../formatDateTime';

describe('toApiDate', () => {
  it('serializes a local Date to its calendar day (no UTC shift)', () => {
    // 1 July 2026, local midnight — must stay 1 July regardless of timezone
    expect(toApiDate(new Date(2026, 6, 1))).toBe('2026-07-01');
  });

  it('is idempotent on an already-formatted date string', () => {
    expect(toApiDate('2026-07-01')).toBe('2026-07-01');
  });

  it('returns undefined for empty/invalid input', () => {
    expect(toApiDate(null)).toBeUndefined();
    expect(toApiDate(undefined)).toBeUndefined();
    expect(toApiDate('not-a-date')).toBeUndefined();
  });
});

describe('parseApiDate', () => {
  it('parses a date-only string to LOCAL midnight (not UTC)', () => {
    const d = parseApiDate('2026-07-01')!;
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(6); // July (0-indexed)
    expect(d.getDate()).toBe(1);
  });

  it('passes a Date through unchanged', () => {
    const input = new Date(2026, 6, 1);
    expect(parseApiDate(input)?.getTime()).toBe(input.getTime());
  });

  it('returns null for empty/invalid input', () => {
    expect(parseApiDate(null)).toBeNull();
    expect(parseApiDate(undefined)).toBeNull();
  });
});
