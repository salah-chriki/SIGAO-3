import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingGate } from '../loading-gate';
import { Skeleton } from '../skeleton';

const Part = ({ name, ready }: { name: string; ready: boolean }) => (ready ? <p>{name}</p> : <Skeleton />);
const page = (first: boolean, second: boolean) => (
  <LoadingGate skeleton={<p>page skeleton</p>}>
    <Part name="alertes" ready={first} />
    <Part name="dossiers" ready={second} />
  </LoadingGate>
);
const settle = () => act(async () => {});

describe('LoadingGate', () => {
  it('shows the page skeleton until every part is there, then the whole page at once', async () => {
    const { rerender } = render(page(false, false));
    await settle();
    expect(screen.getByText('page skeleton')).toBeVisible();

    rerender(page(true, false));
    await settle();
    expect(screen.getByText('page skeleton')).toBeVisible();
    expect(screen.getByText('alertes')).not.toBeVisible();

    rerender(page(true, true));
    await settle();
    expect(screen.queryByText('page skeleton')).toBeNull();
    expect(screen.getByText('alertes')).toBeVisible();
    expect(screen.getByText('dossiers')).toBeVisible();
  });

  it('stays open when a part loads again', async () => {
    const { rerender } = render(page(true, true));
    await settle();
    rerender(page(true, false));
    await settle();
    expect(screen.queryByText('page skeleton')).toBeNull();
    expect(screen.getByText('alertes')).toBeVisible();
  });
});
