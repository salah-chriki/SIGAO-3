/**
 * LifecycleTracker called a hook (useMemo) after the early return of its compact variant, so flipping `variant` on a
 * mounted instance changed the number of hooks between renders and React threw (BUGS-FOUND B1).
 */
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { LifecycleTracker } from '../lifecycle-tracker';

const history = [
  {
    id: 'h1',
    timestamp: '2026-01-01T00:00:00Z',
    actionDate: '2026-01-01',
    userId: 'u',
    action: 'DAO_CREATED',
    stage: 'ELABORATION',
  },
  {
    id: 'h2',
    timestamp: '2026-02-01T00:00:00Z',
    actionDate: '2026-02-01',
    userId: 'u',
    action: 'DAO_SUBMITTED_SM',
    stage: 'VALIDATION_SM',
    endDate: '2026-03-01',
  },
] as never;

describe('LifecycleTracker', () => {
  it.each([
    ['compact → full', 'compact', 'full'],
    ['full → compact', 'full', 'compact'],
  ] as const)('can switch variant while mounted (%s)', (_name, from, to) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender, container } = render(
      <LifecycleTracker currentStage="VALIDATION_SM" history={history} variant={from} />
    );
    expect(() =>
      rerender(<LifecycleTracker currentStage="VALIDATION_SM" history={history} variant={to} />)
    ).not.toThrow();
    // each variant has its own labels: the one switched to is what is shown
    expect(container.textContent).toContain(to === 'compact' ? 'Validation SM' : "Préparation de l’appel d’offres");
  });
});
