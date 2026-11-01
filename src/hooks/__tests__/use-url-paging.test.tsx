import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSyncExternalStore } from 'react';
import { useUrlPaging } from '../use-url-paging';

// next/navigation's useSearchParams follows history.pushState / replaceState; this stand-in does the same
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());
const realPush = window.history.pushState.bind(window.history);
const realReplace = window.history.replaceState.bind(window.history);
const calls: string[] = [];

vi.mock('next/navigation', () => ({
  useSearchParams: () => {
    const search = useSyncExternalStore(
      cb => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      () => window.location.search
    );
    return new URLSearchParams(search);
  },
}));

beforeEach(() => {
  calls.length = 0;
  window.history.pushState = (...args) => {
    calls.push('push');
    realPush(...args);
    notify();
  };
  window.history.replaceState = (...args) => {
    calls.push('replace');
    realReplace(...args);
    notify();
  };
  realReplace(null, '', '/users');
});

const render = (key = 'a', total?: number | null) =>
  renderHook(({ key, total }) => useUrlPaging(key, total), { initialProps: { key, total } });

describe('useUrlPaging', () => {
  it('reads the page and size from the URL', () => {
    realReplace(null, '', '/users?page=3&pageSize=50');
    const { result } = render();
    expect(result.current).toMatchObject({ page: 3, pageSize: 50 });
  });

  it('adds a history entry when the page changes, and drops the default page from the URL', () => {
    const { result } = render();
    act(() => result.current.setPage(2));
    expect(result.current.page).toBe(2);
    expect(window.location.search).toBe('?page=2');
    expect(calls).toEqual(['push']);

    act(() => result.current.setPage(1));
    expect(window.location.search).toBe('');
  });

  it('goes back to page 1 when the page size changes', () => {
    realReplace(null, '', '/users?page=4');
    const { result } = render();
    act(() => result.current.setPageSize(50));
    expect(result.current).toMatchObject({ page: 1, pageSize: 50 });
    expect(window.location.search).toBe('?pageSize=50');
  });

  it('goes back to page 1, in the same render, when the filters change', () => {
    realReplace(null, '', '/users?page=4');
    const { result, rerender } = render('a');
    expect(result.current.page).toBe(4);

    rerender({ key: 'b', total: undefined });
    expect(result.current.page).toBe(1);
    expect(window.location.search).toBe('');
    expect(calls).toEqual(['replace']);
  });

  it('pulls a page past the end back to the last page without adding a history entry', () => {
    realReplace(null, '', '/users?page=99');
    const { result } = render('a', 143);
    expect(result.current.page).toBe(8);
    expect(window.location.search).toBe('?page=8');
    expect(calls).toEqual(['replace']);
  });

  it('leaves a page alone while the total is unknown', () => {
    realReplace(null, '', '/users?page=99');
    const { result } = render('a', null);
    expect(result.current.page).toBe(99);
    expect(calls).toEqual([]);
  });

  it('keeps the other parameters of the URL', () => {
    realReplace(null, '', '/users?tab=a');
    const { result } = render();
    act(() => result.current.setPage(2));
    expect(window.location.search).toBe('?tab=a&page=2');
  });
});
