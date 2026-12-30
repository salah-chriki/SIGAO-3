import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUrlParam, viewDepth, writeUrlParams } from '../use-url-param';
import { setUrl } from '@/test/url-search-params';

vi.mock('next/navigation', async () => ({
  useSearchParams: (await import('@/test/url-search-params')).useSearchParams,
}));

const TABS = ['points', 'regles'] as const;

beforeEach(() => setUrl('/admin/consultation?q=visa'));

describe('useUrlParam', () => {
  it('reads the value from the URL and falls back on an unknown one', () => {
    setUrl('/admin/consultation?onglet=regles');
    expect(renderHook(() => useUrlParam('onglet', 'points', { allowed: TABS })).result.current[0]).toBe('regles');
    setUrl('/admin/consultation?onglet=autre');
    expect(renderHook(() => useUrlParam('onglet', 'points', { allowed: TABS })).result.current[0]).toBe('points');
  });

  it('adds a history entry, keeps the other parameters and leaves the default out', () => {
    const entries = window.history.length;
    const { result } = renderHook(() => useUrlParam('onglet', 'points', { allowed: TABS }));
    act(() => result.current[1]('regles'));
    expect(result.current[0]).toBe('regles');
    expect(window.location.search).toBe('?q=visa&onglet=regles');
    expect(window.history.length).toBe(entries + 1);
    act(() => result.current[1]('points'));
    expect(window.location.search).toBe('?q=visa');
  });

  it('drops the parameters a change makes meaningless', () => {
    setUrl('/dashboard?page=3');
    const { result } = renderHook(() => useUrlParam<string>('direction', 'all', { clear: ['page'] }));
    act(() => result.current[1]('dir-1'));
    expect(window.location.search).toBe('?direction=dir-1');
  });
});

describe('viewDepth', () => {
  it('counts the view changes of the page, not the replaced ones', () => {
    expect(viewDepth()).toBe(0);
    writeUrlParams({ tab: 'documents' });
    writeUrlParams({ tab: 'historique' });
    writeUrlParams({ q: 'a' }, 'replace');
    writeUrlParams({ q: 'a' });
    expect(viewDepth()).toBe(2);
  });
});
