import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFormDraft } from '@/hooks/use-form-draft';
import { draftKey, loadDraft, saveDraft } from '@/lib/form-drafts';
import { useAuthStore } from '@/stores/auth-store';

beforeEach(() => {
  vi.useFakeTimers();
  useAuthStore.setState({ user: { id: 'u1', role: 'ST' } as never });
});
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  useAuthStore.setState({ user: null });
});

describe('useFormDraft', () => {
  it('does not save the starting value, saves after a change once typing pauses', () => {
    const { rerender } = renderHook(({ value }) => useFormDraft({ formId: 'f', value }), {
      initialProps: { value: { title: '' } },
    });
    act(() => vi.advanceTimersByTime(2000));
    expect(localStorage.getItem(draftKey('u1', 'f'))).toBeNull();

    rerender({ value: { title: 'Ré' } });
    rerender({ value: { title: 'Réseau' } });
    act(() => vi.advanceTimersByTime(500));
    expect(localStorage.getItem(draftKey('u1', 'f'))).toBeNull();
    act(() => vi.advanceTimersByTime(400));
    expect(loadDraft('u1', 'f')?.value).toEqual({ title: 'Réseau' });
  });

  it('saves immediately when the page is hidden', () => {
    const { rerender } = renderHook(({ value }) => useFormDraft({ formId: 'f', value }), {
      initialProps: { value: 'a' },
    });
    rerender({ value: 'ab' });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(loadDraft('u1', 'f')?.value).toBe('ab');
  });

  it('offers a saved draft and does not overwrite it before the user chooses', () => {
    saveDraft('u1', 'f', { title: 'ancien' });
    const { result, rerender } = renderHook(({ value }) => useFormDraft({ formId: 'f', value }), {
      initialProps: { value: { title: '' } },
    });
    expect(result.current.pending?.value).toEqual({ title: 'ancien' });

    rerender({ value: { title: 'x' } });
    act(() => vi.advanceTimersByTime(2000));
    expect(loadDraft('u1', 'f')?.value).toEqual({ title: 'ancien' });

    let restored: unknown;
    act(() => {
      restored = result.current.restore();
    });
    expect(restored).toEqual({ title: 'ancien' });
    expect(result.current.pending).toBeNull();
  });

  it('discard deletes the draft; clear deletes it after a successful submit', () => {
    saveDraft('u1', 'f', 'old');
    const { result, rerender } = renderHook(({ value }) => useFormDraft({ formId: 'f', value }), {
      initialProps: { value: '' },
    });
    act(() => result.current.discard());
    expect(loadDraft('u1', 'f')).toBeNull();

    rerender({ value: 'new' });
    act(() => vi.advanceTimersByTime(1000));
    expect(loadDraft('u1', 'f')?.value).toBe('new');
    act(() => result.current.clear());
    expect(loadDraft('u1', 'f')).toBeNull();
    // the submitted value is the new baseline: nothing to save until the next change
    act(() => vi.advanceTimersByTime(1000));
    expect(loadDraft('u1', 'f')).toBeNull();
  });

  it('a dialog form looks for its draft each time it opens', () => {
    const { result, rerender } = renderHook(
      ({ value, open }) => useFormDraft({ formId: 'dlg', value, enabled: open }),
      {
        initialProps: { value: '', open: false },
      }
    );
    expect(result.current.pending).toBeNull();
    saveDraft('u1', 'dlg', 'typed before the error');
    rerender({ value: '', open: true });
    expect(result.current.pending?.value).toBe('typed before the error');
  });

  it('does nothing without a signed-in user', () => {
    useAuthStore.setState({ user: null });
    const { rerender } = renderHook(({ value }) => useFormDraft({ formId: 'f', value }), {
      initialProps: { value: 'a' },
    });
    rerender({ value: 'b' });
    act(() => vi.advanceTimersByTime(2000));
    expect(Object.keys(localStorage).filter(k => k.startsWith('sigao:draft:'))).toEqual([]);
  });
});
