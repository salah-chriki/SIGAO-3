import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/dao/new',
}));

import { SessionWatcher, SESSION_WARNING_MS, tokenExpiryMs } from '../session-watcher';
import { useAuthStore } from '@/stores/auth-store';

const placeholder = (expMs: number) =>
  `${btoa(JSON.stringify({ alg: 'none' }))}.${btoa(JSON.stringify({ exp: Math.floor(expMs / 1000) }))}.`;

const NOW = new Date(2026, 10, 4, 14, 0, 0).getTime();
const logout = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  push.mockReset();
  logout.mockReset();
  window.history.replaceState(null, '', '/dao/new');
});
afterEach(() => {
  vi.useRealTimers();
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

function signIn(expiresInMs: number) {
  useAuthStore.setState({ token: placeholder(NOW + expiresInMs), isAuthenticated: true, logout });
}

describe('SessionWatcher', () => {
  it('reads the expiry of the session placeholder', () => {
    expect(tokenExpiryMs(placeholder(NOW + 60_000))).toBe(NOW + 60_000);
    expect(tokenExpiryMs('garbage')).toBeNull();
    expect(tokenExpiryMs(null)).toBeNull();
  });

  it('warns 5 minutes before expiry, then sends the user to login with the page to come back to', () => {
    signIn(30 * 60_000);
    render(<SessionWatcher />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    act(() => vi.advanceTimersByTime(30 * 60_000 - SESSION_WARNING_MS));
    expect(screen.getByRole('alertdialog', { name: /Votre session expire à 14:30/ })).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(SESSION_WARNING_MS));
    expect(logout).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/login?from=%2Fdao%2Fnew&reason=expired');
  });

  it('"Me reconnecter maintenant" signs out and keeps the return path', () => {
    signIn(2 * 60_000); // already inside the warning window
    render(<SessionWatcher />);
    act(() => screen.getByRole('button', { name: 'Me reconnecter maintenant' }).click());
    expect(logout).toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith('/login?from=%2Fdao%2Fnew&reason=renew');
  });

  it('does nothing when signed out', () => {
    render(<SessionWatcher />);
    act(() => vi.advanceTimersByTime(48 * 3600_000));
    expect(push).not.toHaveBeenCalled();
  });
});
