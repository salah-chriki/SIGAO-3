/**
 * Characterization tests for the Admin dashboard's pending-actions widget (perf/adr/0002 step 2, Phase 5).
 *
 * They pin down which actions the widget lists for a given project list: per stage, per market contract
 * state, the RECEPTION / LIQUIDATION rules (unreachable with today's API, which sends neither execution nor
 * payment and caps the project stage at CONTRACTING, but part of the code), the role badge, the direction
 * abbreviation, the project link, the order, and the empty state.
 *
 * Written before step 2 is implemented and not to be edited while it is. They run with PER_VIEW_DATA off, where
 * the widget reads useProjectStore().projects. The fixtures and expected actions live in pending-actions.fixtures.ts
 * and are reused by the flag-on test, so both paths are held to the same expectations.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';

vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { PendingActionsWidget } from '../pending-actions-widget';
import { DIRECTIONS, EXPECTED_ACTIONS, FIXTURE_PROJECTS, renderedActions } from './pending-actions.fixtures';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';

// Radix ScrollArea needs it; jsdom doesn't have it
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: false } as never;
  useDirectionStore.setState({ directions: DIRECTIONS as never });
});
afterEach(() => {
  useProjectStore.setState({ projects: [] });
  delete window.__SIGAO_FLAGS__;
});

describe('PendingActionsWidget (PER_VIEW_DATA off)', () => {
  it('lists one action per qualifying project, in project order, with role, direction, text and link', () => {
    useProjectStore.setState({ projects: FIXTURE_PROJECTS as never });
    render(<PendingActionsWidget />);
    expect(renderedActions()).toEqual(EXPECTED_ACTIONS);
  });

  it('shows the empty state when no project needs an action', () => {
    useProjectStore.setState({ projects: [FIXTURE_PROJECTS[1], FIXTURE_PROJECTS[8]] as never });
    render(<PendingActionsWidget />);
    expect(screen.getByText('Aucune action en attente')).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
