/**
 * The pending-actions widget with PER_VIEW_DATA on (perf/adr/0002 step 2): its input comes from
 * /projects/pending-action-projects instead of the full project list. Held to the same expected actions as the
 * old path (pending-actions.fixtures.ts). The server returns only projects in an action-producing stage, which
 * SIGAO-API perf/scripts/compare_pending_actions.py checks against the full list.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { DIRECTIONS, EXPECTED_ACTIONS, FIXTURE_PROJECTS, renderedActions } from './pending-actions.fixtures';

const backend = vi.hoisted(() => ({ requested: [] as string[], body: [] as unknown[] }));
vi.mock('@/lib/api', () => ({
  fetchFromApi: vi.fn(async (path: string) => {
    backend.requested.push(path);
    if (path === 'projects/pending-action-projects') return backend.body;
    throw new Error(`Resource not found: ${path} (404)`);
  }),
}));
vi.mock('@/components/shared/transition-link', () => ({
  TransitionLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { PendingActionsWidget } from '../pending-actions-widget';
import { useProjectStore } from '@/stores/project-store';
import { useDirectionStore } from '@/stores/direction-store';

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

const ACTION_STAGES = [
  'VALIDATION_SM',
  'VALIDATION_CE',
  'VALIDATION_ESTIMATION_SB',
  'CONTRACTING',
  'RECEPTION',
  'LIQUIDATION',
];

beforeEach(() => {
  window.__SIGAO_FLAGS__ = { PER_VIEW_DATA: true } as never;
  backend.requested = [];
  backend.body = FIXTURE_PROJECTS.filter(p => ACTION_STAGES.includes(p.stage));
  useDirectionStore.setState({ directions: DIRECTIONS as never });
  useProjectStore.setState({ projects: [] });
});
afterEach(() => {
  delete window.__SIGAO_FLAGS__;
});

describe('PendingActionsWidget (PER_VIEW_DATA on)', () => {
  it('lists the same actions as the old path, from /projects/pending-action-projects, without the full project list', async () => {
    render(<PendingActionsWidget />);
    await waitFor(() => expect(renderedActions()).toEqual(EXPECTED_ACTIONS));
    expect(backend.requested).toEqual(['projects/pending-action-projects']);
    expect(useProjectStore.getState().projects).toEqual([]);
  });

  it('shows the empty state when the endpoint returns nothing, and when it fails', async () => {
    backend.body = [];
    const { unmount } = render(<PendingActionsWidget />);
    await waitFor(() => expect(backend.requested).toHaveLength(1));
    expect(screen.getByText('Aucune action en attente')).toBeInTheDocument();
    unmount();
    backend.body = null as never;
    render(<PendingActionsWidget />);
    expect(await screen.findByText('Aucune action en attente')).toBeInTheDocument();
  });
});
