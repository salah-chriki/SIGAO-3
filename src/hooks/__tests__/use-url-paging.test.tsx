import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUrlPaging } from '../use-url-paging';
import { router, setUrl, useSearchParams } from '@/test/url-search-params';

vi.mock('next/navigation', async () => {
  const helper = await import('@/test/url-search-params');
  return { useSearchParams: helper.useSearchParams, usePathname: helper.usePathname, useRouter: helper.useRouter };
});

const calls: string[] = [];

beforeEach(() => {
  calls.length = 0;
  const push = router.push;
  const replace = router.replace;
  vi.spyOn(router, 'push').mockImplementation(url => {
    calls.push('push');
    push(url);
  });
  vi.spyOn(router, 'replace').mockImplementation(url => {
    calls.push('replace');
    replace(url);
  });
  setUrl('/users');
});
afterEach(() => vi.restoreAllMocks());

const render = (key = 'a', total?: number | null) =>
  renderHook(({ key, total }) => useUrlPaging(key, total), { initialProps: { key, total } });

describe('useUrlPaging', () => {
  it('reads the page and size from the URL', () => {
    setUrl('/users?page=3&pageSize=50');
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
    setUrl('/users?page=4');
    const { result } = render();
    act(() => result.current.setPageSize(50));
    expect(result.current).toMatchObject({ page: 1, pageSize: 50 });
    expect(window.location.search).toBe('?pageSize=50');
  });

  it('goes back to page 1, in the same render, when the filters change', () => {
    setUrl('/users?page=4');
    const { result, rerender } = render('a');
    expect(result.current.page).toBe(4);

    rerender({ key: 'b', total: undefined });
    expect(result.current.page).toBe(1);
    expect(window.location.search).toBe('');
    expect(calls).toEqual(['replace']);
  });

  it('pulls a page past the end back to the last page without adding a history entry', () => {
    setUrl('/users?page=99');
    const { result } = render('a', 143);
    expect(result.current.page).toBe(8);
    expect(window.location.search).toBe('?page=8');
    expect(calls).toEqual(['replace']);
  });

  it('leaves a page alone while the total is unknown', () => {
    setUrl('/users?page=99');
    const { result } = render('a', null);
    expect(result.current.page).toBe(99);
    expect(calls).toEqual([]);
  });

  it('keeps the other parameters of the URL', () => {
    setUrl('/users?tab=a');
    const { result } = render();
    act(() => result.current.setPage(2));
    expect(window.location.search).toBe('?tab=a&page=2');
  });

  describe('while the router has not answered yet', () => {
    beforeEach(() => {
      // Next applies a router navigation a moment later: until then the URL still shows the old page
      vi.spyOn(router, 'push').mockImplementation(() => {});
      vi.spyOn(router, 'replace').mockImplementation(() => {});
    });

    it('shows the page that was asked for, not the URL', () => {
      setUrl('/users?page=4');
      const { result } = render();
      act(() => result.current.setPage(5));
      expect(window.location.search).toBe('?page=4');
      expect(result.current.page).toBe(5);
    });

    it('a filter change is page 1 at once, so the new filters are never fetched with the old page', () => {
      setUrl('/users?page=4');
      const { result, rerender } = render('a');
      rerender({ key: 'b', total: undefined });
      expect(result.current.page).toBe(1);
    });

    it('does not ask the router for the same navigation twice while it is on its way', () => {
      const { result } = render();
      act(() => result.current.setPage(2));
      act(() => result.current.setPage(2));
      expect(router.push).toHaveBeenCalledTimes(1);
    });

    it('can ask for it again once the URL has moved', () => {
      const { result } = render();
      act(() => result.current.setPage(2));
      act(() => setUrl('/users?page=2'));
      act(() => setUrl('/users'));
      act(() => result.current.setPage(2));
      expect(router.push).toHaveBeenCalledTimes(2);
    });

    it('is not settled until the URL shows the page, then is', () => {
      const { result } = render();
      expect(result.current.settled).toBe(true);
      act(() => result.current.setPage(2));
      expect(result.current.settled).toBe(false);
      act(() => setUrl('/users?page=2'));
      expect(result.current.settled).toBe(true);
    });

    it('lets the URL win once it moves somewhere else (the back button)', () => {
      setUrl('/users?page=4');
      const { result } = render();
      act(() => result.current.setPage(5));
      act(() => setUrl('/users?page=3'));
      expect(result.current.page).toBe(3);
    });
  });
});

describe('useUrlPaging and Back', () => {
  it('keeps the page of the URL when the URL itself went back to other filters', () => {
    setUrl('/users?role=ST');
    // the filters' key comes from the URL, as in the pages
    const { result } = renderHook(() => useUrlPaging(useSearchParams().get('role') ?? 'all', null));
    act(() => setUrl('/users?page=3'));
    expect(result.current.page).toBe(3);
    expect(window.location.search).toBe('?page=3');
  });
});
